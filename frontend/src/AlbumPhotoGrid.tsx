import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  pointerWithin,
  useSensor,
  useSensors,
  type CollisionDetection,
} from "@dnd-kit/core";
import {
  SortableContext,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { DotsSix, ImageSquare } from "@phosphor-icons/react";

type GridPhoto = {
  id: string;
  thumbnail: string;
  width?: number;
  height?: number;
};
type TileSize = { width: number; height: number };
type PhotoGridProps = {
  photos: GridPhoto[];
  coverId: string | null;
  sortable: boolean;
  open: (id: string, button: HTMLButtonElement) => void;
  move: (id: string, index: number) => void;
};

const findTarget: CollisionDetection = (input) =>
  input.pointerCoordinates ? pointerWithin(input) : closestCenter(input);
const PHOTO_BATCH_SIZE = 36;
const fallbackRatio = 4 / 3;

function photoRatio(photo: GridPhoto, measured?: number) {
  const ratio =
    photo.width && photo.height
      ? photo.width / photo.height
      : (measured ?? fallbackRatio);
  // Keep exceptionally wide or tall images touchable. The image still fits inside its tile.
  return Math.min(4.5, Math.max(0.45, ratio));
}

function fitRows(ratios: number[], width: number, gap: number): TileSize[] {
  if (!width) return [];
  const sizes: TileSize[] = [];
  const target = Math.min(
    280,
    Math.max(118, width * (width < 620 ? 0.44 : 0.25)),
  );
  let start = 0;
  let total = 0;

  function appendRow(end: number, height: number) {
    for (let photo = start; photo < end; photo++) {
      sizes.push({
        width: Math.floor(ratios[photo] * height),
        height: Math.max(44, height),
      });
    }
    start = end;
    total = 0;
  }

  for (const [index, ratio] of ratios.entries()) {
    const available = width - (index - start) * gap;
    const previousHeight = total ? (available + gap) / total : Infinity;
    // A wide next photo can make an already balanced row too short.
    if (
      available / (total + ratio) < target * 0.73 &&
      previousHeight <= target * 1.35
    )
      appendRow(index, previousHeight);

    total += ratio;
    const fittedHeight = (width - (index - start) * gap) / total;
    if (fittedHeight <= target || index === ratios.length - 1)
      appendRow(index + 1, Math.min(target, fittedHeight));
  }
  return sizes;
}

function PhotoTile({
  photo,
  index,
  isCover,
  sortable,
  open,
  size,
  ratio,
  measure,
}: {
  photo: GridPhoto;
  index: number;
  isCover: boolean;
  sortable: boolean;
  open: PhotoGridProps["open"];
  size?: TileSize;
  ratio: number;
  measure: (id: string, width: number, height: number) => void;
}) {
  const [failed, setFailed] = useState(false);
  const {
    setNodeRef,
    attributes,
    listeners,
    transform,
    transition,
    isDragging,
    isOver,
  } = useSortable({ id: photo.id, disabled: !sortable });
  const label = `查看第 ${index + 1} 张照片${isCover ? "，封面" : ""}`;
  function click(event: MouseEvent<HTMLButtonElement>) {
    open(photo.id, event.currentTarget);
  }
  return (
    <button
      type="button"
      ref={setNodeRef}
      {...(sortable ? listeners : {})}
      aria-pressed={sortable ? isDragging : undefined}
      aria-describedby={sortable ? attributes["aria-describedby"] : undefined}
      className={`album-photo-tile${isDragging ? " is-dragging" : ""}${isOver && sortable ? " is-drop-target" : ""}`}
      style={{
        width: size?.width,
        height: size?.height,
        aspectRatio: ratio,
        transform: transform
          ? `translate3d(${transform.x}px, ${transform.y}px, 0) scale(${transform.scaleX}, ${transform.scaleY})`
          : undefined,
        transition,
      }}
      id={`activity-${photo.id}`}
      aria-label={label}
      onClick={click}
      onContextMenu={sortable ? (event) => event.preventDefault() : undefined}
    >
      {failed ? (
        <ImageSquare className="album-photo-placeholder" aria-hidden="true" />
      ) : (
        <img
          src={photo.thumbnail}
          alt=""
          width={photo.width}
          height={photo.height}
          loading={index < 4 ? "eager" : "lazy"}
          decoding="async"
          draggable={false}
          onLoad={
            photo.width && photo.height
              ? undefined
              : ({ currentTarget }) =>
                  measure(
                    photo.id,
                    currentTarget.naturalWidth,
                    currentTarget.naturalHeight,
                  )
          }
          onError={() => setFailed(true)}
        />
      )}
      {isCover && (
        <span className="album-cover-tag">
          <ImageSquare aria-hidden="true" /> 封面
        </span>
      )}
      {sortable && (
        <DotsSix className="album-grip" aria-hidden="true" weight="bold" />
      )}
    </button>
  );
}

export default function AlbumPhotoGrid({
  photos,
  coverId,
  sortable,
  open,
  move,
}: PhotoGridProps) {
  const [dragged, setDragged] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(PHOTO_BATCH_SIZE);
  const [rowSpace, setRowSpace] = useState({ width: 0, gap: 0 });
  const [measuredRatios, setMeasuredRatios] = useState<Record<string, number>>(
    {},
  );
  const [dragSizes, setDragSizes] = useState<TileSize[] | null>(null);
  const grid = useRef<HTMLElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const nextFocus = useRef<string | null>(null);
  const measureFrame = useRef<number | null>(null);
  const pendingRatios = useRef<Record<string, number>>({});
  const visiblePhotos = useMemo(
    () => photos.slice(0, visibleCount),
    [photos, visibleCount],
  );
  const sortableIds = useMemo(
    () => visiblePhotos.map((photo) => photo.id),
    [visiblePhotos],
  );
  const hasMore = visibleCount < photos.length;
  const ratios = useMemo(
    () =>
      visiblePhotos.map((photo) => photoRatio(photo, measuredRatios[photo.id])),
    [visiblePhotos, measuredRatios],
  );
  const sizes = useMemo(
    () => fitRows(ratios, rowSpace.width, rowSpace.gap),
    [ratios, rowSpace],
  );

  useLayoutEffect(() => {
    const node = grid.current;
    if (!node) return;
    function resize() {
      if (!node) return;
      const width = Math.floor(node.getBoundingClientRect().width);
      const gap = parseFloat(getComputedStyle(node).columnGap) || 0;
      setRowSpace((previous) =>
        previous.width === width && previous.gap === gap
          ? previous
          : { width, gap },
      );
    }
    resize();
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(resize);
      observer.observe(node);
      return () => observer.disconnect();
    }
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  useEffect(
    () => () => {
      if (measureFrame.current !== null)
        cancelAnimationFrame(measureFrame.current);
      measureFrame.current = null;
    },
    [],
  );

  function measure(id: string, width: number, height: number) {
    if (!width || !height || measuredRatios[id] === width / height) return;
    pendingRatios.current[id] = width / height;
    if (measureFrame.current !== null) return;
    measureFrame.current = requestAnimationFrame(() => {
      const measured = pendingRatios.current;
      pendingRatios.current = {};
      measureFrame.current = null;
      setMeasuredRatios((previous) => ({ ...previous, ...measured }));
    });
  }

  useEffect(() => {
    if (
      !hasMore ||
      dragged ||
      !more.current ||
      typeof IntersectionObserver === "undefined"
    )
      return;
    const button = more.current;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && document.activeElement !== button) {
          observer.disconnect();
          setVisibleCount(visibleCount + PHOTO_BATCH_SIZE);
        }
      },
      { rootMargin: "0px 0px 400px 0px" },
    );
    observer.observe(button);
    return () => observer.disconnect();
  }, [hasMore, dragged, visibleCount]);

  useEffect(() => {
    if (!nextFocus.current) return;
    document.getElementById(`activity-${nextFocus.current}`)?.focus();
    nextFocus.current = null;
  }, [visibleCount]);

  const sensors = useSensors(
    useSensor(TouchSensor, {
      activationConstraint: { delay: 420, tolerance: 8 },
    }),
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space"] },
    }),
  );
  const active = photos.find((photo) => photo.id === dragged);
  const position = (id: string | number) =>
    photos.findIndex((photo) => photo.id === id) + 1;
  function finish() {
    setDragged(null);
    setHovered(null);
    setDragSizes(null);
  }

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={findTarget}
        accessibility={{
          screenReaderInstructions: {
            draggable:
              "按空格拿起照片，用方向键移动，再按空格放下。按 Esc 取消。",
          },
          announcements: {
            onDragStart: ({ active }) =>
              `已拿起第 ${position(active.id)} 张照片`,
            onDragOver: ({ over }) =>
              over ? `可移到第 ${position(over.id)} 位` : "已离开照片网格",
            onDragEnd: ({ active, over }) =>
              over && active.id !== over.id
                ? `已放到第 ${position(over.id)} 位`
                : "顺序未变",
            onDragCancel: () => "已取消排序",
          },
        }}
        onDragStart={({ active }) => {
          setDragged(String(active.id));
          setDragSizes(sizes);
        }}
        onDragOver={({ over }) => setHovered(over ? String(over.id) : null)}
        onDragCancel={finish}
        onDragEnd={({ active, over }) => {
          finish();
          if (over && active.id !== over.id && sortable)
            move(String(active.id), position(over.id) - 1);
        }}
      >
        <SortableContext items={sortableIds} strategy={rectSortingStrategy}>
          <section
            ref={grid}
            className={`album-photo-grid${dragged ? " is-sorting" : ""}`}
            aria-label="相册照片"
          >
            {visiblePhotos.map((photo, index) => (
              <PhotoTile
                key={photo.id}
                photo={photo}
                index={index}
                isCover={coverId === photo.id}
                sortable={sortable}
                open={open}
                size={(dragSizes ?? sizes)[index]}
                ratio={ratios[index]}
                measure={measure}
              />
            ))}
          </section>
        </SortableContext>
        <DragOverlay dropAnimation={null} zIndex={12}>
          {active && (
            <div className="album-drag-preview" aria-hidden="true">
              <img src={active.thumbnail} alt="" draggable={false} />
              {hovered && <span>移至第 {position(hovered)} 位</span>}
            </div>
          )}
        </DragOverlay>
      </DndContext>
      {hasMore && (
        <button
          ref={more}
          className="subtle-link album-load-more"
          type="button"
          disabled={Boolean(dragged)}
          onClick={() => {
            nextFocus.current = photos[visibleCount].id;
            setVisibleCount(visibleCount + PHOTO_BATCH_SIZE);
          }}
        >
          显示更多照片
        </button>
      )}
    </>
  );
}
