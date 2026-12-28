import CastleScene from "./CastleScene";
import RecordMomentButton from "./RecordMomentButton";
import CoverHistory, { readDemoCover, replaceDemoCover } from "./CoverHistory";
import CoverCaption from "./CoverCaption";
import { ChristmasInvite, ChristmasPage, isChristmasSeason } from "./Christmas";
import ConfirmAction from "./ConfirmAction";
import PostInteractions from "./PostInteractions";
import TimelineFeed, { TimelineFilters, type TimelineCache } from "./TimelineFeed";
import {
  Members,
  demoIdentity,
  demoMemberName,
  useMemberDirectory,
} from "./members";
import { PushSettings, clearAppNotifications } from "./push";
import { postTime } from "./dates";
import { PlaceCard } from "./Places";
import { MusicPanel, MusicToggle, useBackgroundMusic } from "./Music";
import { ActivityCenter, demoActivity } from "./Activity";
import {
  couple,
  anniversaryLabel,
  useAnniversaryDates,
} from "./profile";
import {
  lazy,
  memo,
  useCallback,
  useMemo,
  Suspense,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  NavLink,
  Link,
  matchPath,
  useSearchParams,
  useLocation,
  type LinkProps,
} from "react-router-dom";
import { loadControls, useGlass } from "./useGlass";
import {
  Heart,
  House,
  Clock,
  MapPin,
  Images,
  Plus,
  ArrowRight,
  ArrowUpRight,
  Sun,
  Moon,
  Camera,
  CalendarBlank,
  LockSimple,
  X,
  SignOut,
  Gear,
  Trash,
  ArrowCounterClockwise,
  ArrowDown,
  ArrowUp,
  PencilSimple,
  FolderPlus,
  Notebook,
  ArrowLeft,
  Check,
  GlobeHemisphereEast,
  DotsThreeCircle,
  ChatCircleDots,
  GameController,
  ListChecks,
  HourglassSimple,
} from "@phosphor-icons/react";
import * as Dialog from "@radix-ui/react-dialog";
import { demoMemories, demoAnniversaries } from "./demo";
import { today } from "./dates";
import type { components, paths } from "./api/schema";
import { request, resetCsrf } from "./api/client";
import {
  defaultPrivacy,
  visitorCanView,
  type Memory,
  type Anniversary,
  type Place,
  type PrivacyPolicy,
} from "./types";
import { VisitorGate } from "./PageIntro";
import {
  MAX_IMAGE_MB,
  PHOTO_ACCEPT,
  isTransparentPhoto,
  photoDataUrl,
  prepareMemoryPhoto,
  preparePhoto,
} from "./imageUpload";
type RecentMemory = components["schemas"]["RecentMemory"];
type MemoryNeighbors =
  paths["/memories/{id}/neighbors"]["get"]["responses"][200]["content"]["application/json"];

const ProfileSettings = lazy(() => import("./ProfileSettings"));
const RecordsPage = lazy(() =>
  import("./LittleWorld").then(({ RecordsPage }) => ({ default: RecordsPage })),
);
const WishesPage = lazy(() =>
  import("./LittleWorld").then(({ WishesPage }) => ({ default: WishesPage })),
);
const Arcade = lazy(() => import("./games/Arcade"));
const AlbumsPage = lazy(() => import("./Albums"));

const nav = [
  ["/", "首页", House],
  ["/timeline", "时光", Clock],
  ["/places", "足迹", MapPin],
  ["/albums", "相册", Images],
] as const;
const mobileNav = [...nav, ["/records", "更多", DotsThreeCircle] as const].map(
  ([href, label, Icon]) => ({ value: href, href, label, icon: <Icon /> }),
);

function TabLink({ href, ...props }: Omit<LinkProps, "to"> & { href: string }) {
  return <Link {...props} to={href} />;
}

const HeaderSurface = memo(function HeaderSurface({ ready }: { ready: boolean }) {
  const { glass } = useGlass(loadControls, ready, 350);
  return glass ? (
    <glass.Glass variant="regular" className="glass-header-surface" aria-hidden />
  ) : (
    <div className="glass-header-surface glass-lite" aria-hidden />
  );
});

const MobileNavigation = memo(function MobileNavigation({ ready }: { ready: boolean }) {
  const { pathname } = useLocation();
  const [screen] = useState(() => matchMedia("(max-width: 767px)"));
  const [mobile, setMobile] = useState(screen.matches);
  useEffect(() => {
    const resize = () => setMobile(screen.matches);
    screen.addListener(resize);
    return () => screen.removeListener(resize);
  }, [screen]);
  const { glass, keepFallback } = useGlass(loadControls, ready && mobile);
  if (!mobile) return null;
  const index = mobileNav.findIndex(({ href }) =>
    matchPath({ path: href, end: href === "/" }, pathname),
  );
  if (glass) return (
    <glass.TabBar
      className="mobile-nav"
      aria-label="手机导航"
      items={mobileNav}
      value={mobileNav[index]?.value ?? null}
      link={TabLink}
    />
  );
  return (
    <nav
      className="mobile-nav glass-lite"
      aria-label="手机导航"
      style={{ "--lg-tabs": mobileNav.length, "--selected": index } as CSSProperties}
      onFocusCapture={keepFallback}
      onPointerDownCapture={keepFallback}
    >
      {index >= 0 && <span className="nav-selection" aria-hidden />}
      {mobileNav.map(({ href, label, icon }, i) => (
        <Link key={href} to={href} aria-current={i === index ? "page" : undefined}>
          {icon}
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  );
});

const privacyModules = [
  ["home", "首页", "封面、相恋天数和首页内容"],
  ["timeline", "时光", "仅展示逐条标记为公开的摘要"],
  ["anniversaries", "纪念日", "展示纪念日名称和倒数日期"],
  ["albums", "相册", "展示相册和其中的照片"],
  ["places", "足迹", "展示管理员发布的城市长卷"],
] as const;
const demo = import.meta.env.VITE_DEMO !== "false";
function LoadingBlock({ className = "" }: { className?: string }) {
  return <span className={`loading-block ${className}`} aria-hidden="true" />;
}
async function isBlankMemoryImage(image: HTMLImageElement) {
  const src = image.getAttribute("src") ?? "";
  if (!/^(data:image\/(webp|png);base64,|\/api\/v1\/(public\/)?memories\/[^/]+\/thumbnail)/.test(src))
    return false;
  if (image.naturalWidth * image.naturalHeight > 1800 * 1800) return false;
  try {
    await image.decode?.();
    if (!image.isConnected || image.getAttribute("src") !== src) return false;
    return isTransparentPhoto(image);
  } catch {
    // Keep the image visible if the browser cannot read canvas pixels.
    return false;
  }
}

function MemoryThumbnail({ src, title }: { src: string; title: string }) {
  const [attempt, setAttempt] = useState(0);
  const [blank, setBlank] = useState(false);
  const [failed, setFailed] = useState(false);
  const exhausted = failed && attempt >= 2;
  useEffect(() => {
    if (!failed || exhausted) return;
    const timer = window.setTimeout(() => {
      setFailed(false);
      setAttempt((previous) => previous + 1);
    }, attempt === 0 ? 500 : 1500);
    return () => window.clearTimeout(timer);
  }, [attempt, failed, exhausted]);

  if (blank)
    return <span className="no-photo">预览图完全透明，点开查看详情</span>;
  if (failed)
    return (
      <span className="no-photo" role="status">
        {exhausted ? "预览加载失败，点开查看原图" : "正在重新加载照片…"}
      </span>
    );
  return (
    <img
      src={src}
      alt={title}
      loading="lazy"
      decoding="async"
      onLoad={(event) =>
        void isBlankMemoryImage(event.currentTarget).then(setBlank)
      }
      onError={() => setFailed(true)}
    />
  );
}

const MemoryCard = memo(function MemoryCard({
  m,
  author,
  onOpen,
}: {
  m: Memory | RecentMemory;
  author: string | null;
  onOpen: (memory: Memory | RecentMemory) => void;
}) {
  const isPreview = "summary" in m;
  const image = isPreview ? m.thumbnail : m.image;
  const open = () => onOpen(m);
  return (
    <article className="memory-card">
      <button className="photo-button" onClick={open}>
        {image ? (
          <MemoryThumbnail key={image} src={image} title={m.title} />
        ) : (
          <div className="no-photo">
            <Notebook size={44} />
            <span>文字也能留住一刻</span>
          </div>
        )}
      </button>
      <div className="memory-copy">
        <div className="meta">
          <span>{m.date.replace(/-/g, ".")}</span>
          {author && <span>{author}</span>}
          {author && m.publishedAt && (
            <time dateTime={m.publishedAt} title="发布时间">
              {postTime(m.publishedAt)}
            </time>
          )}
        </div>
        <button className="text-title" onClick={open}>
          {m.title}
        </button>
        <p>{isPreview ? m.summary : m.publicSummary || m.body}</p>
        <div className="card-bottom">
          <span className="tag">{m.tag}</span>
          {author && m.published && (
            <button
              className="memory-discuss"
              onClick={open}
              aria-label={`查看${m.title}的点赞和评论`}
            >
              <ChatCircleDots size={18} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
});

function MemoryDetailPhoto({
  src,
  title,
  member,
}: {
  src: string;
  title: string;
  member: boolean;
}) {
  const [blank, setBlank] = useState(false);
  if (blank)
    return (
      <p className="error" role="status">
        这张配图完全透明。{member && "请在「编辑回忆」中移除它，再选择原照片。"}
      </p>
    );
  return (
    <img
      className="detail-photo"
      decoding="async"
      src={src}
      alt={title}
      onLoad={(event) =>
        void isBlankMemoryImage(event.currentTarget).then(setBlank)
      }
    />
  );
}

function MemoryLoadingCards({ count }: { count: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, index) => (
        <article
          className="memory-card loading-card"
          key={index}
          aria-hidden="true"
        >
          <LoadingBlock className="loading-photo" />
          <div className="memory-copy">
            <LoadingBlock className="loading-line short" />
            <LoadingBlock className="loading-line title" />
            <LoadingBlock className="loading-line" />
            <LoadingBlock className="loading-line medium" />
          </div>
        </article>
      ))}
    </>
  );
}
function AnniversaryLoadingRows() {
  return (
    <div
      className="anniversary-loading"
      role="status"
      aria-label="纪念日加载中"
    >
      {Array.from({ length: 3 }, (_, index) => (
        <LoadingBlock className="loading-anniversary-row" key={index} />
      ))}
    </div>
  );
}
function PlaceLoadingCards() {
  return (
    <div className="place-loading" role="status" aria-label="足迹加载中">
      {Array.from({ length: 3 }, (_, index) => (
        <LoadingBlock className="loading-place" key={index} />
      ))}
    </div>
  );
}
function AnniversaryLoadingCards() {
  return (
    <>
      {Array.from({ length: 3 }, (_, index) => (
        <article
          className="anniversary-paper loading-anniversary-card"
          key={index}
          aria-hidden="true"
        >
          <LoadingBlock className="loading-line medium" />
          <LoadingBlock className="loading-line" />
          <LoadingBlock className="loading-number" />
        </article>
      ))}
    </>
  );
}
function initialCover() {
  return demo ? readDemoCover().current : "";
}
function demoPrivacy() {
  try {
    const saved = localStorage.getItem("shiguang:privacy");
    return saved ? (JSON.parse(saved) as PrivacyPolicy) : defaultPrivacy;
  } catch {
    return defaultPrivacy;
  }
}
export default function App() {
  const [recentMemories, setRecentMemories] = useState<RecentMemory[]>([]);
  const [timelineRevision, refreshTimeline] = useState(0);
  const timelineCache = useRef<TimelineCache>(new Map());
  const [memoryOrder, setMemoryOrder] = useState<string[]>([]);
  const [homeMemoryId, setHomeMemoryId] = useState<string | null>(null);
  const [loginHint, setLoginHint] = useState("");
  const [loginUsername, setLoginUsername] = useState("");
  const [activityTarget, setActivityTarget] = useState<HTMLDivElement | null>(
    null,
  );
  const [activityHome, setActivityHome] = useState<HTMLDivElement | null>(null);
  const [memories, setMemories] = useState<Memory[]>(
      demo && sessionStorage.getItem("shiguang:demo-user") ? demoMemories : [],
    ),
    [anniversaries, setAnniversaries] = useState<Anniversary[]>(
      demo && sessionStorage.getItem("shiguang:demo-user")
        ? demoAnniversaries
        : [],
    ),
    [user, setUser] = useState<string | null>(() =>
      demo ? sessionStorage.getItem("shiguang:demo-user") : null,
    ),
    [userRole, setUserRole] = useState<string | null>(() =>
      demo && sessionStorage.getItem("shiguang:demo-user") ? "ADMIN" : null,
    ),
    [loaded, setLoaded] = useState(demo),
    [memoriesLoading, setMemoriesLoading] = useState(false),
    [anniversariesLoading, setAnniversariesLoading] = useState(false),
    [placesLoading, setPlacesLoading] = useState(false),
    [placesError, setPlacesError] = useState(""),
    [resourceRetry, setResourceRetry] = useState(0),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [modal, setModal] = useState<
      "login" | "edit" | "anniversary" | "place" | null
    >(null),
    [selected, setSelected] = useState<Memory | null>(null),
    [editing, setEditing] = useState<Memory | null>(null),
    [editingAnniversary, setEditingAnniversary] = useState<Anniversary | null>(
      null,
    ),
    [anniversaryLunar, setAnniversaryLunar] = useState(false),
    [places, setPlaces] = useState<Place[]>([]),
    [editingPlace, setEditingPlace] = useState<Place | null>(null),
    [imageData, setImageData] = useState(""),
    [placeImage, setPlaceImage] = useState(""),
    [coverImage, setCoverImage] = useState(initialCover),
    [coverBusy, setCoverBusy] = useState(false),
    [busy, setBusy] = useState(false),
    [formError, setFormError] = useState("");
  const [privacy, setPrivacy] = useState<PrivacyPolicy>(() =>
    demo ? demoPrivacy() : defaultPrivacy,
  );
  const [privacyDraft, setPrivacyDraft] = useState<PrivacyPolicy>(() =>
    demo ? demoPrivacy() : defaultPrivacy,
  );
  const [privacyBusy, setPrivacyBusy] = useState(false);
  const music = useBackgroundMusic(user, loaded);
  const members = useMemberDirectory(user);
  const memoryAuthor = (m: Pick<Memory, "authorId">) =>
    typeof m.authorId === "number"
      ? members.find((member) => member.id === m.authorId)?.name || "未署名"
      : m.authorId
        ? demoMemberName(m.authorId)
        : "未署名";
  const loadGeneration = useRef(0);
  type Resource =
    | "memories/recent"
    | "memories/order"
    | "memories"
    | "trash"
    | "anniversaries"
    | "places";
  const resourceLoads = useRef(new Map<Resource, AbortController>());
  const readyResources = useRef(new Set<Resource>());
  const failedResources = useRef(new Set<Resource>());
  const activityResourceKey = useRef("");
  const memorySelection = useRef(0);
  const [memoryImageBusy, setMemoryImageBusy] = useState(false);
  const [memoryImageError, setMemoryImageError] = useState("");
  const placeSelection = useRef(0);
  const [placeImageBusy, setPlaceImageBusy] = useState(false);
  function cancelResource(resource: Resource, keepReady = false) {
    resourceLoads.current.get(resource)?.abort();
    resourceLoads.current.delete(resource);
    failedResources.current.delete(resource);
    if (keepReady) readyResources.current.add(resource);
    else {
      readyResources.current.delete(resource);
      if (resource === "memories/order") setMemoryOrder([]);
    }
    updateResourceLoading();
  }
  function updateResourceLoading() {
    const loads = resourceLoads.current;
    setMemoriesLoading(loads.has("memories/recent") || loads.has("memories") || loads.has("trash"));
    setAnniversariesLoading(loads.has("anniversaries"));
    setPlacesLoading(loads.has("places"));
  }
  function resetResources() {
    for (const controller of resourceLoads.current.values()) controller.abort();
    resourceLoads.current.clear();
    readyResources.current.clear();
    failedResources.current.clear();
    timelineCache.current = new Map();
    setRecentMemories([]);
    setMemoryOrder([]);
    setHomeMemoryId(null);
    activityResourceKey.current = "";
    ++memorySelection.current;
    setMemoryImageBusy(false);
    ++placeSelection.current;
    setPlaceImageBusy(false);
    setCoverBusy(false);
    setBusy(false);
    setPlacesError("");
  }
  useEffect(
    () => () => {
      for (const controller of resourceLoads.current.values())
        controller.abort();
    },
    [],
  );
  useEffect(() => {
    const expired = () => {
      ++loadGeneration.current;
      resetResources();
      setMemoriesLoading(false);
      setAnniversariesLoading(false);
      setPlacesLoading(false);
      setModal(null);
      setEditingPlace(null);
      setPlaceImage("");
      resetCsrf();
      setUser(null);
      setUserRole(null);
      setMemories([]);
      setAnniversaries([]);
      setPlaces([]);
      setSelected(null);
      setEditing(null);
      setImageData("");
      setCoverImage("");
      setPrivacy(defaultPrivacy);
      setLoaded(true);
      setNotice("登录已过期，请重新登录");
    };
    window.addEventListener("shiguang:auth-expired", expired);
    return () => window.removeEventListener("shiguang:auth-expired", expired);
  }, []);
  const [dark, setDark] = useState(
    () => document.documentElement.dataset.theme === "dark",
  );
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const { pathname } = location;
  const anniversaryPreview = useRef<HTMLDivElement>(null);
  const anniversaryDates = useAnniversaryDates(
    anniversaries,
    pathname === "/"
      ? 4
      : pathname === "/anniversaries"
        ? anniversaries.length
        : 0,
    pathname === "/" ? anniversaryPreview : undefined,
  );
  const christmasHome = pathname === "/" && isChristmasSeason();
  const q = params.get("q") || "",
    tag = params.get("tag") || "烟火日常";
  const timelineKey = JSON.stringify([user, tag, q, timelineRevision]);
  const activityId = user ? params.get("activity") : null;
  const canSeeTimeline = Boolean(user) || visitorCanView(privacy, "timeline");
  const timelineDetail =
    loaded && pathname === "/timeline" && canSeeTimeline
      ? params.get("memory") || activityId
      : null;
  const homeCanShowMemories =
    Boolean(user) ||
    (visitorCanView(privacy, "home") && visitorCanView(privacy, "timeline"));
  const homeDetail = pathname === "/" && homeCanShowMemories ? homeMemoryId : null;
  const memoryTarget = timelineDetail || homeDetail;
  const detailKey = JSON.stringify([pathname, memoryTarget, user]);
  const neighborRequest = useRef<AbortController | null>(null);
  const [stepping, setStepping] = useState(false);
  useEffect(() => {
    setStepping(false);
    return () => {
      neighborRequest.current?.abort();
      neighborRequest.current = null;
    };
  }, [detailKey]);
  const [activityMemory, setActivityMemory] = useState<{
    key: string;
    status: "loading" | "done" | "error";
    message?: string;
  }>();
  const [activityMemoryRetry, retryActivityMemory] = useState(0);
  const visible = useMemo(
    () =>
      memories.filter(
        (m) => !m.deleted && (user || (m.published && m.publicVisible)),
      ),
    [memories, user],
  );
  const filtered = useMemo(
    () =>
      demo
        ? visible.filter(
            (m) =>
              m.tag === tag &&
              (!q ||
                `${m.title}${user ? m.body : m.publicSummary}`.includes(q)),
          )
        : [],
    [visible, user, q, tag],
  );
  useEffect(() => {
    const theme = dark ? "dark" : "light";
    if (document.documentElement.dataset.theme !== theme)
      document.documentElement.dataset.theme = theme;
  }, [dark]);
  useEffect(() => {
    setSelected(null);
    setHomeMemoryId(null);
    setError("");
    setPlacesError("");
    failedResources.current.clear();
  }, [pathname]);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => setNotice(""), 4000);
      return () => clearTimeout(t);
    }
  }, [notice]);
  const memoryLoading = Boolean(
    memoryTarget &&
    (activityMemory?.key !== detailKey || activityMemory.status === "loading"),
  );
  const memoryError =
    memoryTarget && activityMemory?.key === detailKey && activityMemory.status === "error"
      ? activityMemory.message
      : undefined;
  useEffect(() => {
    if (!memoryTarget) return;
    const key = detailKey;
    const controller = new AbortController();
    const done = (memory?: Memory, message?: string) => {
      if (controller.signal.aborted) return;
      setSelected(memory ?? null);
      setActivityMemory({ key, status: message ? "error" : "done", message });
    };
    setSelected(null);
    setActivityMemory({ key, status: "loading" });
    if (demo) {
      const memory = memories.find((m) => m.id === memoryTarget && !m.deleted);
      done(memory, memory ? undefined : "这段回忆已经删除或不存在");
    } else
      void request<Memory>(`${user ? "" : "/public"}/memories/${encodeURIComponent(memoryTarget)}`, {
        signal: controller.signal,
      }).then((memory) => done(memory), (e: Error) => done(undefined, e.message));
    return () => controller.abort();
  }, [detailKey, memoryTarget, activityMemoryRetry, user]);
  useEffect(() => {
    if (!activityId || pathname === "/timeline" || pathname.startsWith("/albums/"))
      return;
    if (
      !demo &&
      ((pathname === "/places" &&
        (!readyResources.current.has("places") || placesLoading)) ||
        (pathname === "/anniversaries" &&
          (!readyResources.current.has("anniversaries") ||
            anniversariesLoading)))
    )
      return;
    // The route loader also handles activity links; do not fetch the list twice.
    const root = document.querySelector("main");
    if (!root) return;
    const observer = new MutationObserver(() => focus());
    let target: HTMLElement | null = null;
    const timeout = setTimeout(() => observer.disconnect(), 8000);
    let timer: ReturnType<typeof setTimeout>;
    const focus = () => {
      const el = document.getElementById(`activity-${activityId}`);
      if (!el || !root.contains(el)) return;
      target = el;
      observer.disconnect();
      clearTimeout(timeout);
      el.classList.add("activity-focus");
      el.scrollIntoView({ block: "center", behavior: "instant" });
      timer = setTimeout(() => el.classList.remove("activity-focus"), 3000);
    };
    observer.observe(root, { childList: true, subtree: true });
    focus();
    return () => {
      observer.disconnect();
      clearTimeout(timeout);
      clearTimeout(timer);
      target?.classList.remove("activity-focus");
    };
  }, [location.key, activityId, pathname, placesLoading, anniversariesLoading]);
  async function load() {
    const generation = ++loadGeneration.current;
    resetResources();
    setLoaded(false);
    setCoverImage("");
    setError("");
    setMemoriesLoading(false);
    setAnniversariesLoading(false);
    setPlacesLoading(false);
    setPlaces([]);
    try {
      const [me, policy] = await Promise.all([
        request<{ name: string | null; role: string | null }>("/auth/me"),
        request<PrivacyPolicy>("/public/privacy"),
      ]);
      if (generation !== loadGeneration.current) return;
      const nextUser = me?.name || null;
      setUser(nextUser);
      setUserRole(me?.role || null);
      setPrivacy(policy);
      setPrivacyDraft(policy);
      setLoaded(true);
      const signedIn = Boolean(nextUser);
      const prefix = signedIn ? "" : "/public";
      if (signedIn || visitorCanView(policy, "home")) {
        setCoverImage(`/api/v1${prefix}/media/cover`);
      }
    } catch (e) {
      if (generation === loadGeneration.current) {
        setError((e as Error).message);
        setMemoriesLoading(false);
        setAnniversariesLoading(false);
      }
    } finally {
      if (generation === loadGeneration.current) setLoaded(true);
    }
  }
  useEffect(() => {
    if (!demo) void load();
  }, []);
  useEffect(() => {
    if (demo || !loaded) return;
    const wanted = new Set<Resource>();
    const prefix = user ? "" : "/public";
    if (pathname === "/" && homeCanShowMemories) wanted.add("memories/recent");
    if (homeDetail) wanted.add("memories/order");
    if (pathname === "/admin" && user) wanted.add("memories");
    if (pathname === "/admin" && user) wanted.add("trash");
    if (
      ["/", "/anniversaries"].includes(pathname) &&
      (user || visitorCanView(privacy, "anniversaries"))
    )
      wanted.add("anniversaries");
    if (pathname === "/places" && (user || visitorCanView(privacy, "places")))
      wanted.add("places");
    const activity = new URLSearchParams(location.search).get("activity");
    const activityKey = activity
      ? `${location.key}:${pathname}:${activity}`
      : "";
    if (activityKey && activityResourceKey.current !== activityKey) {
      if (wanted.has("places")) cancelResource("places");
      if (wanted.has("anniversaries")) cancelResource("anniversaries");
    }
    activityResourceKey.current = activityKey;
    for (const resource of resourceLoads.current.keys()) {
      if (!wanted.has(resource)) cancelResource(resource);
    }
    const generation = loadGeneration.current;
    const current = (resource: Resource, controller: AbortController) =>
      generation === loadGeneration.current &&
      resourceLoads.current.get(resource) === controller;
    for (const resource of wanted) {
      if (
        readyResources.current.has(resource) ||
        failedResources.current.has(resource) ||
        resourceLoads.current.has(resource)
      )
        continue;
      const controller = new AbortController();
      resourceLoads.current.set(resource, controller);
      const path = resource === "trash" ? "/trash" : `${prefix}/${resource}`;
      void request<RecentMemory[] | string[] | Memory[] | Anniversary[] | Place[]>(path, {
        signal: controller.signal,
      })
        .then((rows) => {
          if (!current(resource, controller)) return;
          readyResources.current.add(resource);
          if (resource === "memories/recent") setRecentMemories(rows as RecentMemory[]);
          else if (resource === "memories/order") setMemoryOrder(rows as string[]);
          else if (resource === "places") {
            setPlaces(rows as Place[]);
            setPlacesError("");
          } else if (resource === "anniversaries")
            setAnniversaries(rows as Anniversary[]);
          else
            setMemories((previous) =>
              resource === "trash"
                ? [
                    ...previous.filter((item) => !item.deleted),
                    ...(rows as Memory[]),
                  ]
                : [
                    ...(rows as Memory[]),
                    ...previous.filter(
                      (item) =>
                        item.deleted &&
                        !(rows as Memory[]).some((row) => row.id === item.id),
                    ),
                  ],
            );
        })
        .catch((e) => {
          if (!current(resource, controller) || controller.signal.aborted)
            return;
          failedResources.current.add(resource);
          if (resource === "places") setPlacesError((e as Error).message);
          else setError((e as Error).message);
        })
        .finally(() => {
          if (!current(resource, controller)) return;
          resourceLoads.current.delete(resource);
          updateResourceLoading();
        });
    }
    updateResourceLoading();
  }, [loaded, pathname, privacy, user, location.key, resourceRetry, homeDetail, homeCanShowMemories]);
  function invalidateResources(...resources: Resource[]) {
    for (const resource of resources) cancelResource(resource);
    setResourceRetry((value) => value + 1);
  }
  function invalidateMemories() {
    invalidateResources("memories/recent", "memories/order", "memories", "trash");
    timelineCache.current = new Map();
    refreshTimeline((n) => n + 1);
  }
  function retryResources() {
    failedResources.current.clear();
    setError("");
    setPlacesError("");
    setResourceRetry((value) => value + 1);
  }
  async function savePrivacy() {
    setPrivacyBusy(true);
    try {
      const normalized =
        privacyDraft.mode === "PRIVATE"
          ? {
              ...privacyDraft,
              home: false,
              timeline: false,
              anniversaries: false,
              albums: false,
              places: false,
            }
          : privacyDraft;
      const saved = demo
        ? normalized
        : await request<PrivacyPolicy>("/admin/privacy", {
            method: "PUT",
            body: JSON.stringify(normalized),
          });
      if (demo) localStorage.setItem("shiguang:privacy", JSON.stringify(saved));
      setPrivacy(saved);
      setPrivacyDraft(saved);
      setNotice(
        saved.mode === "PRIVATE"
          ? "访客入口已经轻轻合上"
          : "访客可见范围已经更新",
      );
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setPrivacyBusy(false);
    }
  }
  const openEdit = useCallback((m: Memory | null = null) => {
    ++memorySelection.current;
    setMemoryImageBusy(false);
    setEditing(m);
    setMemoryImageError("");
    setImageData(m?.image || "");
    setFormError("");
    setModal(user ? "edit" : "login");
  }, [user]);
  async function chooseImage(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    const selection = ++memorySelection.current;
    setMemoryImageBusy(true);
    setMemoryImageError("");
    setFormError("");
    try {
      const data = await photoDataUrl(
        await prepareMemoryPhoto(file, demo ? 1000 : 1800),
      );
      if (selection === memorySelection.current) setImageData(data);
    } catch (error) {
      if (selection === memorySelection.current)
        setMemoryImageError((error as Error).message);
    } finally {
      if (selection === memorySelection.current) setMemoryImageBusy(false);
    }
  }
  async function choosePlaceImage(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    const selection = ++placeSelection.current;
    setPlaceImageBusy(true);
    try {
      const data = await photoDataUrl(
        await preparePhoto(file, { maxSide: 3200, panorama: true }),
      );
      if (selection !== placeSelection.current) return;
      setPlaceImage(data);
      setFormError("");
    } catch (error) {
      if (selection === placeSelection.current)
        setFormError((error as Error).message || "长卷读取失败，请换一张再试");
    } finally {
      if (selection === placeSelection.current) setPlaceImageBusy(false);
    }
  }
  async function chooseCover(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file || !user) return;
    const generation = loadGeneration.current;
    setCoverBusy(true);
    try {
      const data = await photoDataUrl(
        await preparePhoto(file, { maxSide: 2200, preserveTransparency: true }),
      );
      if (generation !== loadGeneration.current) return;
      const raw = JSON.stringify(data);
      if (demo) {
        if (!replaceDemoCover(data)) return;
        demoActivity(
          "cover",
          "cover",
          "updated",
          "首页封面",
          "更换了首页封面",
          "/",
        );
      } else
        await request("/settings/cover", {
          method: "PUT",
          body: JSON.stringify({ value: raw }),
        });
      if (generation !== loadGeneration.current) return;
      setCoverImage(demo ? data : `/api/v1/media/cover?updated=${Date.now()}`);
      setNotice("新的封面已经换好啦");
    } catch (e) {
      if (generation === loadGeneration.current)
        setNotice((e as Error).message);
    } finally {
      if (generation === loadGeneration.current) setCoverBusy(false);
    }
  }
  function openPlace(place: Place | null = null) {
    ++placeSelection.current;
    setPlaceImageBusy(false);
    setEditingPlace(place);
    setPlaceImage("");
    setFormError("");
    setModal(userRole === "ADMIN" ? "place" : "login");
  }
  function openAnniversary(a: Anniversary | null = null) {
    setEditingAnniversary(a);
    setAnniversaryLunar(Boolean(a?.lunar));
    setFormError("");
    setModal(user ? "anniversary" : "login");
  }
  async function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setFormError("");
    try {
      if (demo) {
        const demoUser = String(f.get("username")) || couple.male;
        setUser(demoMemberName(demoUser));
        setUserRole("ADMIN");
        setMemories(demoMemories);
        setAnniversaries(demoAnniversaries);
        sessionStorage.setItem("shiguang:demo-username", demoUser);
        sessionStorage.setItem("shiguang:demo-user", demoMemberName(demoUser));
        setNotice("已进入示例编辑模式，内容保存在当前浏览器");
      } else {
        await request("/auth/login", {
          method: "POST",
          body: JSON.stringify(Object.fromEntries(f)),
        });
        resetCsrf();
        await load();
      }
      setModal(null);
      setLoginHint("");
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function logout() {
    try {
      if (!demo) await request("/auth/logout", { method: "POST" });
      music.stop();
      ++loadGeneration.current;
      resetResources();
      setModal(null);
      setEditingPlace(null);
      setPlaceImage("");
      resetCsrf();
      setUser(null);
      setUserRole(null);
      if (demo) {
        sessionStorage.removeItem("shiguang:demo-user");
        sessionStorage.removeItem("shiguang:demo-username");
      }
      clearAppNotifications();
      setMemories([]);
      setAnniversaries([]);
      setPlaces([]);
      setSelected(null);
      if (!demo) await load();
      setNotice("已退出双人空间");
    } catch (e) {
      setNotice((e as Error).message);
    }
  }
  async function saveMemory(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (memoryImageBusy || memoryImageError) return;
    setBusy(true);
    setFormError("");
    const f = new FormData(e.currentTarget);
    const m: Memory = {
      id: editing?.id || crypto.randomUUID(),
      title: String(f.get("title")),
      body: String(f.get("body")),
      date: String(f.get("date")),
      // Locations belong in the Footprints module. A daily post never makes
      // the author stop to fill in a city before publishing.
      city: editing?.city || "",
      tag: String(f.get("tag")),
      image: imageData,
      published: true,
      publicVisible: f.get("publicVisible") === "on",
      publicSummary: String(f.get("publicSummary")),
      version: editing?.version || 0,
      ...(demo && user
        ? {
            authorId: editing ? editing.authorId : demoIdentity(user),
            publishedAt: editing
              ? editing.publishedAt
              : new Date().toISOString(),
          }
        : {}),
    };
    try {
      if (m.publicVisible && !m.publicSummary.trim())
        throw new Error("公开前请填写独立的公开摘要");
      const saved = demo
        ? m
        : await request<Memory>(
            "/memories" + (editing ? "/" + editing.id : ""),
            { method: editing ? "PATCH" : "POST", body: JSON.stringify(m) },
          );
      if (demo)
        demoActivity(
          "memories",
          saved.id,
          editing ? "updated" : "created",
          saved.title,
          editing ? "修改了回忆" : "新增了回忆",
          `/timeline?activity=${saved.id}`,
        );
      if (!demo) invalidateMemories();
      setMemories((prev) => [saved, ...prev.filter((x) => x.id !== saved.id)]);
      setModal(null);
      setNotice(m.published ? "这一刻，已经好好收藏" : "草稿已保存");
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function remove(m: Memory, restore = false) {
    if (!demo) {
      await request(
        restore ? "/trash/" + m.id + "/restore" : "/memories/" + m.id,
        { method: restore ? "POST" : "DELETE" },
      );
      invalidateMemories();
    }
    setMemories((prev) =>
      prev.map((x) => (x.id === m.id ? { ...x, deleted: !restore } : x)),
    );
    if (demo)
      demoActivity(
        "memories",
        m.id,
        restore ? "restored" : "deleted",
        m.title,
        restore ? "恢复了回忆" : "删除了回忆",
        `/timeline?activity=${m.id}`,
      );
    setNotice(restore ? "回忆已恢复" : "已移入回收站，可在管理页恢复");
  }
  async function saveAnniversary(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setFormError("");
    const lunarMonth = Number(f.get("lunarMonth"));
    const lunarDay = Number(f.get("lunarDay"));
    const lunar = anniversaryLunar
      ? { month: lunarMonth, day: lunarDay }
      : undefined;
    try {
      const item: Anniversary = {
        id: editingAnniversary?.id || crypto.randomUUID(),
        title: String(f.get("title")),
        date: lunar
          ? (await import("./lunar")).nextLunarBirthday(lunar.month, lunar.day)
          : String(f.get("date")),
        annual: Boolean(lunar) || f.get("annual") === "on",
        lunar,
        dateLabel: lunar ? `农历${lunarMonth}月${lunarDay}日` : undefined,
        sortOrder: editingAnniversary?.sortOrder,
      };
      // `dateLabel` and `sortOrder` are presentation state. Keep the API payload
      // limited to the editable anniversary fields.
      const { dateLabel: _dateLabel, sortOrder: _sortOrder, ...payload } = item;
      const saved = demo
        ? item
        : await request<Anniversary>(
            "/anniversaries" + (editingAnniversary ? "/" + item.id : ""),
            {
              method: editingAnniversary ? "PATCH" : "POST",
              body: JSON.stringify(payload),
            },
          );
      if (!demo) cancelResource("anniversaries", true);
      setAnniversaries((items) =>
        editingAnniversary
          ? items.map((a) => (a.id === saved.id ? saved : a))
          : [...items, saved],
      );
      setModal(null);
      if (demo)
        demoActivity(
          "anniversaries",
          saved.id,
          editingAnniversary ? "updated" : "created",
          saved.title,
          editingAnniversary ? "修改了纪念日" : "新增了纪念日",
          `/anniversaries?activity=${saved.id}`,
        );
      setNotice(
        editingAnniversary ? "纪念日已更新" : "又多了一个值得记住的日子",
      );
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function deleteAnniversary(a: Anniversary) {
    if (!demo) {
      await request(`/anniversaries/${a.id}`, { method: "DELETE" });
      cancelResource("anniversaries", true);
    }
    setAnniversaries((items) => items.filter((item) => item.id !== a.id));
    if (demo)
      demoActivity(
        "anniversaries",
        a.id,
        "deleted",
        a.title,
        "删除了纪念日",
        `/anniversaries?activity=${a.id}`,
      );
    setNotice("纪念日已删除");
  }
  async function moveAnniversary(id: string, direction: -1 | 1) {
    const currentIndex = anniversaries.findIndex((a) => a.id === id);
    const nextIndex = currentIndex + direction;
    if (currentIndex < 0 || nextIndex < 0 || nextIndex >= anniversaries.length)
      return;
    const next = [...anniversaries];
    [next[currentIndex], next[nextIndex]] = [
      next[nextIndex],
      next[currentIndex],
    ];
    setAnniversaries(next);
    try {
      if (!demo)
        await request("/anniversaries/reorder", {
          method: "PATCH",
          body: JSON.stringify({ ids: next.map((a) => a.id) }),
        });
    } catch (e) {
      setAnniversaries(anniversaries);
      setNotice((e as Error).message);
    }
  }
  async function savePlace(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (placeImageBusy) return;
    if (!editingPlace && !placeImage)
      return setFormError("请先上传生成好的城市长卷");
    const generation = loadGeneration.current;
    setBusy(true);
    try {
      const input = {
        city: String(f.get("city")),
        ...(placeImage ? { panoramaImage: placeImage } : {}),
        visitDate: String(f.get("visitDate")) || null,
        description: String(f.get("description")),
      };
      const place: Place = demo
        ? {
            ...editingPlace,
            id: editingPlace?.id || crypto.randomUUID(),
            ...input,
            panoramaImage: placeImage || editingPlace?.panoramaImage,
            sortOrder: editingPlace?.sortOrder ?? places.length,
          }
        : await request<Place>(
            `/admin/places${editingPlace ? `/${editingPlace.id}` : ""}`,
            {
              method: editingPlace ? "PATCH" : "POST",
              body: JSON.stringify(input),
            },
          );
      if (generation !== loadGeneration.current) return;
      if (!demo) {
        // A write cannot turn a partial/failed initial list into a complete cache.
        if (readyResources.current.has("places"))
          cancelResource("places", true);
        else invalidateResources("places");
      }
      if (demo)
        demoActivity(
          "places",
          place.id,
          editingPlace ? "updated" : "created",
          place.city,
          editingPlace ? "修改了足迹" : "新增了足迹",
          `/places?activity=${place.id}`,
        );
      setPlaces((items) =>
        editingPlace
          ? items.map((item) => (item.id === place.id ? place : item))
          : [...items, place],
      );
      setModal(null);
      setEditingPlace(null);
      setNotice(editingPlace ? "足迹已经更新" : "新的城市长卷已经放进足迹");
    } catch (e) {
      if (generation === loadGeneration.current)
        setFormError((e as Error).message);
    } finally {
      if (generation === loadGeneration.current) setBusy(false);
    }
  }
  async function deletePlace(place: Place) {
    const generation = loadGeneration.current;
    if (!demo) {
      await request(`/admin/places/${place.id}`, { method: "DELETE" });
      if (generation !== loadGeneration.current) return;
      if (readyResources.current.has("places"))
        cancelResource("places", true);
      else invalidateResources("places");
    }
    setPlaces((items) => items.filter((item) => item.id !== place.id));
    if (demo)
      demoActivity(
        "places",
        place.id,
        "deleted",
        place.city,
        "删除了足迹",
        `/places?activity=${place.id}`,
      );
    setNotice("足迹已删除");
  }
  async function movePlace(id: string, direction: -1 | 1) {
    const generation = loadGeneration.current;
    const index = places.findIndex((place) => place.id === id),
      target = index + direction;
    if (index < 0 || target < 0 || target >= places.length) return;
    const next = [...places];
    [next[index], next[target]] = [next[target], next[index]];
    setPlaces(next);
    try {
      if (!demo)
        await request("/admin/places/reorder", {
          method: "PATCH",
          body: JSON.stringify({ ids: next.map((place) => place.id) }),
        });
    } catch (e) {
      if (generation !== loadGeneration.current) return;
      setPlaces(places);
      setNotice((e as Error).message);
    }
  }
  const sectionHead = (title: string, subtitle: string, action?: ReactNode) => (
    <div className="page-heading">
      <div>
        <span className="kicker">OUR LITTLE WORLD</span>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      {action}
    </div>
  );
  const showTimelineMemory = useCallback(
    (id: string) => {
      const next = new URLSearchParams(params);
      next.set("memory", id);
      next.delete("activity");
      setParams(next, { replace: true, preventScrollReset: true });
    },
    [params, setParams],
  );
  function closeMemory() {
    neighborRequest.current?.abort();
    neighborRequest.current = null;
    setStepping(false);
    setSelected(null);
    if (homeDetail) setHomeMemoryId(null);
    else if (timelineDetail) {
      const next = new URLSearchParams(params);
      next.delete("activity");
      next.delete("memory");
      setParams(next, { replace: true, preventScrollReset: true });
    }
  }
  async function stepMemory(direction: -1 | 1) {
    if (!selected) return;
    if (!demo && timelineDetail) {
      if (neighborRequest.current) return;
      const controller = new AbortController();
      neighborRequest.current = controller;
      setStepping(true);
      try {
        const result = await request<MemoryNeighbors>(
          `${user ? "" : "/public"}/memories/${encodeURIComponent(selected.id)}/neighbors`,
          { signal: controller.signal },
        );
        if (controller.signal.aborted) return;
        const id = direction < 0 ? result.previous : result.next;
        if (id !== selected.id) showTimelineMemory(id);
      } catch (e) {
        if (!controller.signal.aborted) setNotice((e as Error).message);
      } finally {
        if (neighborRequest.current === controller) {
          neighborRequest.current = null;
          setStepping(false);
        }
      }
      return;
    }
    const ids = homeDetail ? memoryOrder : visible.map((m) => m.id);
    if (!ids.length) return;
    const index = ids.indexOf(selected.id);
    const next = (index + direction + ids.length) % ids.length;
    if (homeDetail) setHomeMemoryId(ids[next]);
    else if (timelineDetail) showTimelineMemory(ids[next]);
    else setSelected(visible[next]);
  }

  const openCard = useCallback(
    (m: Memory | RecentMemory) => {
      if (!("summary" in m)) setSelected(m);
      else if (pathname === "/timeline") showTimelineMemory(m.id);
      else setHomeMemoryId(m.id);
    },
    [pathname, showTimelineMemory],
  );
  function card(m: Memory | RecentMemory) {
    return (
      <MemoryCard
        key={m.id}
        m={m}
        author={user ? memoryAuthor(m) : null}
        onOpen={openCard}
      />
    );
  }
  const emptyTimeline = (
    <div className="empty">
      <Notebook size={42} />
      <h2>这里还没有回忆</h2>
      <p>换个关键词，或记下今天的故事。</p>
    </div>
  );
  return (
    <Members.Provider value={members}>
      <header className="site-header">
        <HeaderSurface ready={loaded} />
        <Link to="/" className="brand">
          <span className="brand-icon">
            <Heart weight="fill" />
          </span>
          <strong>
            拾光<span>OUR DAYS</span>
          </strong>
        </Link>
        <nav aria-label="主导航">
          {nav.map(([url, label, Icon]) => (
            <NavLink key={url} to={url}>
              <Icon size={19} />
              {label}
            </NavLink>
          ))}
          <div className="more-menu">
            <button
              className="more-menu-trigger"
              type="button"
              aria-haspopup="menu"
            >
              <DotsThreeCircle size={19} />
              更多
            </button>
            <div role="menu" aria-label="更多功能">
              <Link role="menuitem" to="/records">
                <ChatCircleDots />
                记录盒<span>留言、故事和声音</span>
              </Link>
              <Link role="menuitem" to="/play">
                <GameController />
                一起玩<span>小游戏与双人榜</span>
              </Link>
              <Link role="menuitem" to="/wishes">
                <ListChecks />
                愿望单<span>以后一起完成</span>
              </Link>
            </div>
          </div>
        </nav>
        <div className="header-actions">
          <MusicToggle music={music} />
          {user && (
            <div ref={setActivityTarget} className="activity-header-slot" />
          )}
          <button
            className="icon-button"
            onClick={() => setDark(!dark)}
            aria-label={dark ? "切换浅色" : "切换深色"}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          {user ? (
            <>
              <Link className="profile" to="/admin" aria-label="管理我们的空间">
                {user.slice(0, 1)}
              </Link>
              <button
                className="icon-button"
                aria-label="退出登录"
                onClick={logout}
              >
                <SignOut />
              </button>
            </>
          ) : (
            <button
              className="login-button"
              onClick={() => {
                setFormError("");
                setModal("login");
              }}
            >
              <LockSimple size={15} />
              进入我们的小世界
            </button>
          )}
        </div>
      </header>
      <audio
        id="site-music"
        ref={music.audioRef}
        data-testid="background-audio"
        aria-hidden="true"
      />
      <main
        className={christmasHome && loaded && (user || visitorCanView(privacy, "home"))
          ? "christmas-home"
          : undefined}
      >
        <ActivityCenter
          user={user}
          home={pathname === "/"}
          headerTarget={activityTarget}
          homeTarget={activityHome}
        />
        {error && (
          <div className="error" role="alert">
            {error}
            <button
              onClick={() => {
                if (failedResources.current.size) retryResources();
                else void load();
              }}
            >
              重新加载
            </button>
          </div>
        )}
        {!loaded ? (
          <div className="skeleton" aria-label="正在加载回忆" />
        ) : (
          <>
            {pathname === "/" &&
              (user || visitorCanView(privacy, "home") ? (
                <>
                  <section className={`hero castle-hero${christmasHome ? " christmas-hero" : ""}`}>
                    <CastleScene christmas={christmasHome} />
                    <div className="hero-copy">
                      <div className="couple-label">
                        <span className="avatar">晴</span>
                        <span className="avatar second">杰</span>
                        <span>
                          {couple.female} <Heart size={13} weight="fill" />{" "}
                          {couple.male}的小小宇宙
                        </span>
                      </div>
                      <h1>
                        把我们，
                        <br />
                        写进<span className="pink-word">日常</span>。
                      </h1>
                      <p className="hero-description">
                        有些日子闪闪发光，有些日子平平常常。
                        <br />
                        只要身边是你，就都值得收藏。
                      </p>
                      <div className="hero-buttons">
                        <RecordMomentButton onRecord={openEdit} />
                        <Link className="subtle-link" to="/timeline">
                          翻翻我们的故事
                          <ArrowRight size={17} />
                        </Link>
                      </div>
                    </div>
                    <div className="hero-visual">
                      <div className="hero-photo">
                        {coverImage ? (
                          <img
                            src={coverImage}
                            alt="我们的封面照片"
                            fetchPriority="high"
                            decoding="async"
                          />
                        ) : (
                          <div
                            className="hero-photo-placeholder"
                            role="status"
                            aria-label="封面加载中"
                          />
                        )}
                        <div className="photo-caption">
                          <CoverCaption
                            key={user ?? ""}
                            member={Boolean(user)}
                            fallback={christmasHome ? "和你一起看灯。" : "和你一起，哪里都是好天气。"}
                          />
                          {user ? (
                            <label
                              className="cover-change"
                              title="更换首页封面"
                            >
                              <input
                                type="file"
                                aria-label="更换首页封面"
                                accept={PHOTO_ACCEPT}
                                onChange={chooseCover}
                                disabled={coverBusy}
                              />
                              <span
                                className="cover-change-icon"
                                aria-hidden="true"
                              >
                                {coverBusy ? (
                                  <HourglassSimple size={15} />
                                ) : (
                                  <Camera size={15} />
                                )}
                              </span>
                              <span
                                className="sr-only"
                                aria-live="polite"
                                aria-atomic="true"
                              >
                                {coverBusy ? "正在更换首页封面" : ""}
                              </span>
                            </label>
                          ) : (
                            <Heart size={22} aria-hidden="true" />
                          )}
                        </div>
                      </div>
                      {user && <CoverHistory />}
                    </div>
                  </section>
                  {christmasHome && <ChristmasInvite />}
                  {user && <div ref={setActivityHome} />}
                  <section className="world-menu castle-rooms" aria-label="我们的小功能">
                    <Link to="/records" className="world-menu-main">
                      <ChatCircleDots weight="duotone" />
                      <span>
                        <strong>记录盒</strong>
                        <small>留言、睡前故事、对话与语音</small>
                      </span>
                      <ArrowRight />
                    </Link>
                    <Link to="/play">
                      <GameController weight="duotone" />
                      <span>
                        <strong>一起玩</strong>
                        <small>你画我猜、十秒哼歌和默契来信</small>
                      </span>
                    </Link>
                    <Link to="/wishes">
                      <ListChecks weight="duotone" />
                      <span>
                        <strong>未来愿望</strong>
                        <small>把以后想做的事写下来</small>
                      </span>
                    </Link>
                    <Link to="/albums">
                      <Images weight="duotone" />
                      <span>
                        <strong>照片墙</strong>
                        <small>事件与事物，两本相册</small>
                      </span>
                    </Link>
                  </section>
                  <div className="home-columns">
                    <section className="recent">
                      <div className="section-title">
                        <h2>
                          最近的<span>小美好</span>
                          <span className="tiny-flower">✳</span>
                        </h2>
                        <Link to="/timeline">
                          全部回忆
                          <ArrowUpRight size={16} />
                        </Link>
                      </div>
                      <div className="memory-grid">
                        {memoriesLoading ? (
                          <MemoryLoadingCards count={2} />
                        ) : (
                          (demo ? visible.slice(0, 2) : recentMemories).map(card)
                        )}
                        {!memoriesLoading && (demo ? visible : recentMemories).length === 0 && (
                          <div className="home-memory-empty">
                            <LockSimple weight="duotone" />
                            <p>
                              {visitorCanView(privacy, "timeline")
                                ? "还没有写给访客看的时光。"
                                : "这里的故事，登录后再慢慢翻。"}
                            </p>
                          </div>
                        )}
                      </div>
                    </section>
                    <aside>
                      <div className="anniversary-paper" ref={anniversaryPreview}>
                        <div className="paper-heading">
                          <CalendarBlank size={21} />
                          <h2>值得记住的日子</h2>
                          <Link to="/anniversaries" aria-label="查看全部纪念日">
                            <ArrowUpRight size={20} />
                          </Link>
                        </div>
                        {anniversariesLoading ? (
                          <AnniversaryLoadingRows />
                        ) : (
                          anniversaryDates.map(({ item: a, timing, placeholder }) => {
                            return (
                              <div
                                className="anniversary-row"
                                id={`activity-${a.id}`}
                                key={a.id}
                              >
                                <div>
                                  <strong>{a.title}</strong>
                                  <small>{anniversaryLabel(a)}</small>
                                </div>
                                <span>
                                  {timing ? (
                                    <>{timing.label} <b>{timing.days}</b> 天</>
                                  ) : placeholder}
                                </span>
                              </div>
                            );
                          })
                        )}
                        <p className="paper-note">
                          平凡的日历，因为你有了期待。
                        </p>
                      </div>
                      <Link to="/places" className="places-promo">
                        <div>
                          <span className="small-caps">PLACES WITH YOU</span>
                          <h3>
                            把喜欢的地方，
                            <br />
                            都走成我们的足迹。
                          </h3>
                          <span className="subtle-link">
                            看看我们去过哪儿 <ArrowRight size={16} />
                          </span>
                        </div>
                        <GlobeHemisphereEast size={80} weight="duotone" />
                      </Link>
                    </aside>
                  </div>
                </>
              ) : (
                <VisitorGate
                  title="首页也暂时只留给我们"
                  onLogin={() => setModal("login")}
                />
              ))}
            {pathname === "/christmas" &&
              (user || visitorCanView(privacy, "home") ? (
                <ChristmasPage />
              ) : (
                <VisitorGate
                  title="冬日来信，登录后一起拆开"
                  onLogin={() => setModal("login")}
                />
              ))}
            {pathname === "/timeline" &&
              (canSeeTimeline ? (
                <>
                  {sectionHead(
                    "时光有迹，喜欢有声。",
                    "把散落在生活里的小美好，一页一页收好。",
                    user ? (
                      <button className="primary" onClick={() => openEdit()}>
                        <Plus size={20} aria-hidden="true" />
                        新增回忆
                      </button>
                    ) : undefined,
                  )}
                  <TimelineFilters query={q} tag={tag} />
                  {demo ? (
                    filtered.length ? (
                      <div className="timeline-grid">{filtered.map(card)}</div>
                    ) : emptyTimeline
                  ) : (
                    <TimelineFeed
                      key={timelineKey}
                      cacheKey={timelineKey}
                      cache={timelineCache.current}
                      guest={!user}
                      tag={tag}
                      query={q}
                      defer={Boolean(activityId && memoryLoading)}
                      renderCard={card}
                      skeleton={<MemoryLoadingCards count={4} />}
                      empty={emptyTimeline}
                    />
                  )}
                </>
              ) : (
                <VisitorGate
                  title="这些时光，等登录后再一起翻看"
                  onLogin={() => setModal("login")}
                />
              ))}
            {pathname.startsWith("/albums") && (
              <Suspense
                fallback={<div className="skeleton" aria-label="正在打开相册" />}
              >
                <AlbumsPage
                  key={String(Boolean(user))}
                  user={user}
                  onLogin={() => setModal("login")}
                  albumId={
                    pathname.startsWith("/albums/")
                      ? decodeURIComponent(pathname.slice(8))
                      : null
                  }
                  publicAllowed={visitorCanView(privacy, "albums")}
                />
              </Suspense>
            )}
            {pathname === "/records" && (
              <Suspense fallback={<div className="skeleton" aria-label="正在打开记录盒" />}>
                <RecordsPage
                  key={String(Boolean(user))}
                  user={user}
                  onLogin={() => setModal("login")}
                />
              </Suspense>
            )}
            {(pathname === "/play" || pathname.startsWith("/play/")) && (
              user ? (
                <Suspense fallback={<div className="skeleton" aria-label="正在打开游戏厅" />}>
                  <Arcade key={user} user={user} />
                </Suspense>
              ) : (
                <VisitorGate title="小游戏先替我们保守秘密" onLogin={() => setModal("login")} />
              )
            )}
            {pathname === "/wishes" && (
              <Suspense fallback={<div className="skeleton" aria-label="正在打开愿望单" />}>
                <WishesPage
                  key={String(Boolean(user))}
                  user={user}
                  onLogin={() => setModal("login")}
                />
              </Suspense>
            )}
            {pathname === "/places" &&
              (user || visitorCanView(privacy, "places") ? (
                <>
                  {sectionHead(
                    "世界很大，我们一起。",
                    "每一幅长卷，都是我们共同到过的一座城市。",
                    userRole === "ADMIN" ? (
                      <button className="primary" onClick={() => openPlace()}>
                        <Plus size={20} aria-hidden="true" />
                        上传长卷
                      </button>
                    ) : undefined,
                  )}
                  <section className="place-stories">
                    {!loaded || placesLoading ? (
                      <PlaceLoadingCards />
                    ) : (
                      places.map((place, index) => (
                        <PlaceCard
                          key={`${user ? "private" : "public"}:${place.id}`}
                          place={place}
                          index={index}
                          total={places.length}
                          canManage={userRole === "ADMIN"}
                          onMove={movePlace}
                          onEdit={openPlace}
                          onDelete={deletePlace}
                        />
                      ))
                    )}
                    {placesError && (
                      <div className="empty" role="alert">
                        <p>{placesError}</p>
                        <button className="secondary" onClick={retryResources}>
                          重新加载足迹
                        </button>
                      </div>
                    )}
                    {loaded &&
                      !placesLoading &&
                      !placesError &&
                      places.length === 0 && (
                        <div className="empty module-empty">
                          <MapPin size={42} />
                          <h2>足迹还没有内容</h2>
                          <p>从这里添加第一个想记住的地点。</p>
                        </div>
                      )}
                  </section>
                </>
              ) : (
                <VisitorGate
                  title="足迹先留在两个人的地图里"
                  onLogin={() => setModal("login")}
                />
              ))}
            {pathname === "/anniversaries" &&
              (user || visitorCanView(privacy, "anniversaries") ? (
                <>
                  {sectionHead(
                    "日历里的偏爱。",
                    "有些日期，只是念起来就会微笑。",
                    user ? (
                      <button
                        className="primary"
                        onClick={() => openAnniversary()}
                      >
                        <Plus size={20} aria-hidden="true" />
                        新增纪念日
                      </button>
                    ) : undefined,
                  )}
                  <div className="anniversary-grid">
                    {anniversariesLoading ? (
                      <AnniversaryLoadingCards />
                    ) : (
                      anniversaryDates.map(({ item: a, timing, placeholder }, index) => {
                        return (
                          <article
                            className="anniversary-paper"
                            id={`activity-${a.id}`}
                            key={a.id}
                          >
                            <div className="anniv-head">
                              <span className="anniv-icon">
                                <CalendarBlank size={17} />
                              </span>
                              <h2>{a.title}</h2>
                            </div>
                            <p>
                              {anniversaryLabel(a)}
                              {a.annual && (
                                <span className="anniv-tag">每年纪念</span>
                              )}
                              {a.lunar && timing && (
                                <span className="next-lunar-date">
                                  下次公历日期：{timing.date}
                                </span>
                              )}
                            </p>
                            <div className="anniv-days">
                              {timing ? (
                                <>
                                  <span>{timing.label}</span>
                                  <strong>{timing.days}</strong>
                                  <span>天</span>
                                </>
                              ) : placeholder}
                            </div>
                            {user && (
                              <div
                                className="anniv-actions"
                                aria-label={`${a.title}的操作`}
                              >
                                <button
                                  onClick={() => moveAnniversary(a.id, -1)}
                                  disabled={index === 0}
                                  aria-label={`上移${a.title}`}
                                  title="上移"
                                >
                                  <ArrowUp size={18} />
                                </button>
                                <button
                                  onClick={() => moveAnniversary(a.id, 1)}
                                  disabled={index === anniversaries.length - 1}
                                  aria-label={`下移${a.title}`}
                                  title="下移"
                                >
                                  <ArrowDown size={18} />
                                </button>
                                <button
                                  onClick={() => openAnniversary(a)}
                                  aria-label={`编辑${a.title}`}
                                  title="编辑"
                                >
                                  <PencilSimple size={18} />
                                </button>
                                <ConfirmAction
                                  title="删除这个纪念日？"
                                  description={`「${a.title}」将从纪念日列表移除，删除后无法恢复。`}
                                  onConfirm={() => deleteAnniversary(a)}
                                >
                                  <button
                                    className="danger"
                                    aria-label={`删除${a.title}`}
                                    title="删除"
                                  >
                                    <Trash size={18} aria-hidden="true" />
                                  </button>
                                </ConfirmAction>
                              </div>
                            )}
                          </article>
                        );
                      })
                    )}
                    {user && !anniversariesLoading && (
                      <button
                        className="anniversary-paper add-card"
                        onClick={() => openAnniversary()}
                      >
                        <Plus size={20} aria-hidden="true" />
                        <span>再记一个值得记住的日子</span>
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <VisitorGate
                  title="特别的日子，登录后再慢慢数"
                  onLogin={() => setModal("login")}
                />
              ))}
            {pathname === "/admin" && (
              <>
                {sectionHead(
                  "整理我们的小世界。",
                  "每一段回忆，都值得被好好照顾。",
                )}
                {!user ? (
                  <div className="empty">
                    <LockSimple size={36} />
                    <h2>这是两个人的私密空间</h2>
                    <button
                      className="primary"
                      onClick={() => setModal("login")}
                    >
                      登录
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="admin-note">
                      <Gear />{" "}
                      {demo
                        ? "当前为演示管理，内容只保存在这个浏览器。"
                        : "双人共同维护；新记录默认私密。"}
                    </div>
                    <Suspense fallback={<div className="skeleton" aria-label="正在打开设置" />}>
                      <ProfileSettings
                        user={user}
                        onSaved={async (nickname, loginRequired, username) => {
                          if (loginRequired) {
                            music.stop();
                            clearAppNotifications();
                            setLoginUsername(username);
                            setLoginHint(
                              "个人信息已更新，请使用更新后的账号信息重新登录。",
                            );
                            await load();
                            setNotice("账号已更新，请使用新的登录信息重新登录");
                            setFormError("");
                            setModal("login");
                          } else {
                            setUser(nickname);
                            setNotice("个人信息已保存");
                          }
                        }}
                      />
                      <PushSettings />
                      <MusicPanel music={music} />
                    </Suspense>
                    {userRole === "ADMIN" && (
                      <section
                        className="privacy-panel"
                        aria-labelledby="privacy-title"
                      >
                        <div className="privacy-panel-heading">
                          <div className="privacy-panel-icon">
                            <LockSimple weight="duotone" />
                          </div>
                          <div>
                            <h2 id="privacy-title">访客可见设置</h2>
                            <p>
                              这里决定未登录的人能够看到哪些内容，真正的数据权限也会在后端同步生效。
                            </p>
                          </div>
                        </div>
                        <fieldset className="privacy-mode">
                          <legend>整站访客模式</legend>
                          <label
                            className={
                              privacyDraft.mode === "PRIVATE" ? "selected" : ""
                            }
                          >
                            <input
                              type="radio"
                              name="privacy-mode"
                              checked={privacyDraft.mode === "PRIVATE"}
                              onChange={() =>
                                setPrivacyDraft((value) => ({
                                  ...value,
                                  mode: "PRIVATE",
                                }))
                              }
                            />
                            <span>
                              <strong>完全私密</strong>
                              <small>访客只能看到温柔的登录提示</small>
                            </span>
                          </label>
                          <label
                            className={
                              privacyDraft.mode === "SELECTED" ? "selected" : ""
                            }
                          >
                            <input
                              type="radio"
                              name="privacy-mode"
                              checked={privacyDraft.mode === "SELECTED"}
                              onChange={() =>
                                setPrivacyDraft((value) => ({
                                  ...value,
                                  mode: "SELECTED",
                                }))
                              }
                            />
                            <span>
                              <strong>允许精选内容公开</strong>
                              <small>
                                开放下面的模块及当前背景音乐，不开放曲库管理
                              </small>
                            </span>
                          </label>
                        </fieldset>
                        <fieldset
                          className="privacy-modules"
                          disabled={privacyDraft.mode === "PRIVATE"}
                        >
                          <legend>访客可以进入</legend>
                          {privacyModules.map(([key, label, description]) => (
                            <label key={key}>
                              <span>
                                <strong>{label}</strong>
                                <small>{description}</small>
                              </span>
                              <input
                                type="checkbox"
                                checked={privacyDraft[key]}
                                onChange={(event) =>
                                  setPrivacyDraft((value) => ({
                                    ...value,
                                    [key]: event.target.checked,
                                  }))
                                }
                              />
                            </label>
                          ))}
                        </fieldset>
                        <div className="privacy-panel-footer">
                          <p>
                            关闭某个模块后，首页仍可保留它的入口，访客点开时会看到私密提示。
                          </p>
                          <button
                            className="primary"
                            onClick={savePrivacy}
                            disabled={privacyBusy}
                          >
                            {privacyBusy ? "正在保存" : "保存访客设置"}
                          </button>
                        </div>
                      </section>
                    )}
                    {memories.map((m) => (
                      <div className="admin-row" key={m.id}>
                        <div>
                          <strong>{m.title}</strong>
                          <small>
                            {m.deleted
                              ? "回收站"
                              : !m.published
                                ? "草稿"
                                : m.publicVisible
                                  ? "公开精选"
                                  : "双人私密"}{" "}
                            · {m.date}
                          </small>
                        </div>
                        {m.deleted ? (
                          <button
                            onClick={() =>
                              void remove(m, true).catch((error: Error) =>
                                setNotice(error.message),
                              )
                            }
                          >
                            <ArrowCounterClockwise />
                            恢复
                          </button>
                        ) : (
                          <div>
                            <button onClick={() => openEdit(m)}>编辑</button>
                            <ConfirmAction
                              title="将这段回忆移入回收站？"
                              description={`「${m.title}」将移入回收站，可以在管理页恢复。`}
                              confirmLabel="移入回收站"
                              pendingLabel="正在移入…"
                              onConfirm={() => remove(m)}
                            >
                              <button aria-label={"删除" + m.title}>
                                <Trash aria-hidden="true" />
                              </button>
                            </ConfirmAction>
                          </div>
                        )}
                      </div>
                    ))}
                  </>
                )}
              </>
            )}
            {![
              "/",
              "/timeline",
              "/christmas",
              "/albums",
              "/places",
              "/admin",
              "/anniversaries",
              "/records",
              "/play",
              "/wishes",
            ].includes(pathname) &&
              !pathname.startsWith("/albums/") &&
              !pathname.startsWith("/play/") && (
                <div className="empty">
                  <h1>这一页，还没有写下故事。</h1>
                  <Link to="/">回到首页</Link>
                </div>
              )}
          </>
        )}
      </main>
      <footer>
        <div className="brand-footer">
          <Heart weight="fill" size={15} />
          拾光
        </div>
        <p>把普通的日子，过成喜欢的样子。</p>
        <a
          className="icp-link"
          href="https://beian.miit.gov.cn/"
          target="_blank"
          rel="noopener noreferrer"
        >
          苏ICP备2026086858号-1
        </a>
      </footer>
      <MobileNavigation ready={loaded} />
      {notice && (
        <div className="toast" role="status">
          <Check />
          {notice}
        </div>
      )}
      <Dialog.Root
        open={modal !== null}
        onOpenChange={(o) => {
          if (!o) {
            ++memorySelection.current;
            setMemoryImageBusy(false);
            ++placeSelection.current;
            setPlaceImageBusy(false);
            setModal(null);
          }
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="overlay" />
          <Dialog.Content className="modal">
            <Dialog.Close className="close" aria-label="关闭">
              <X />
            </Dialog.Close>
            <Dialog.Title>
              {modal === "login"
                ? "回到我们的小世界"
                : modal === "anniversary"
                  ? editingAnniversary
                    ? "修改这个特别的日子"
                    : "记住一个特别的日子"
                  : modal === "place"
                    ? editingPlace
                      ? "整理这条足迹"
                      : "上传一幅城市长卷"
                    : editing
                      ? "再写一点，这段回忆"
                      : "今天，有什么小美好？"}
            </Dialog.Title>
            <Dialog.Description>
              {modal === "login"
                ? demo
                  ? "当前是示例空间，进入后可体验编辑。"
                  : loginHint || "只有你们两人可以登录，完整故事只对彼此可见。"
                : modal === "place"
                  ? "请上传已经制作完成的横向长卷，普通成员只能浏览。"
                  : "不必是大事，想记住的就值得。"}
            </Dialog.Description>
            {modal === "login" ? (
              <form onSubmit={login}>
                <label>
                  账户
                  <input
                    name="username"
                    required
                    autoComplete="username"
                    defaultValue={demo ? couple.male : loginUsername}
                  />
                </label>
                {!demo && (
                  <label>
                    密码
                    <input
                      name="password"
                      type="password"
                      required
                      autoComplete="current-password"
                    />
                  </label>
                )}
                {formError && (
                  <p className="error" role="alert">
                    {formError}
                  </p>
                )}
                <button className="primary" disabled={busy}>
                  {busy ? "正在进入…" : demo ? "进入示例空间" : "登录"}
                </button>
              </form>
            ) : modal === "anniversary" ? (
              <form
                key={editingAnniversary?.id || "new-anniversary"}
                onSubmit={saveAnniversary}
              >
                <label>
                  纪念日名称
                  <input
                    name="title"
                    required
                    maxLength={100}
                    defaultValue={editingAnniversary?.title}
                  />
                </label>
                <fieldset className="calendar-choice">
                  <legend>日期类型</legend>
                  <label className="checkbox">
                    <input
                      type="radio"
                      name="calendar"
                      checked={!anniversaryLunar}
                      onChange={() => setAnniversaryLunar(false)}
                    />
                    公历日期
                  </label>
                  <label className="checkbox">
                    <input
                      type="radio"
                      name="calendar"
                      checked={anniversaryLunar}
                      onChange={() => setAnniversaryLunar(true)}
                    />
                    农历日期
                  </label>
                </fieldset>
                {anniversaryLunar ? (
                  <div className="form-row">
                    <label>
                      农历月份
                      <select
                        name="lunarMonth"
                        defaultValue={editingAnniversary?.lunar?.month || 1}
                      >
                        {Array.from(
                          { length: 12 },
                          (_, index) => index + 1,
                        ).map((month) => (
                          <option key={month} value={month}>
                            {month} 月
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      农历日期
                      <select
                        name="lunarDay"
                        defaultValue={editingAnniversary?.lunar?.day || 1}
                      >
                        {Array.from(
                          { length: 30 },
                          (_, index) => index + 1,
                        ).map((day) => (
                          <option key={day} value={day}>
                            {day} 日
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                ) : (
                  <label>
                    日期
                    <input
                      name="date"
                      type="date"
                      required
                      defaultValue={editingAnniversary?.date || today()}
                    />
                  </label>
                )}
                <label className="checkbox">
                  <input
                    type="checkbox"
                    name="annual"
                    defaultChecked={editingAnniversary?.annual ?? false}
                    disabled={anniversaryLunar}
                  />
                  每年重复
                </label>
                {anniversaryLunar && (
                  <p className="form-hint">
                    <CalendarBlank />
                    农历日期会在每年自动换算为对应的公历日期。
                  </p>
                )}
                {formError && (
                  <p className="error" role="alert">
                    {formError}
                  </p>
                )}
                <button className="primary" disabled={busy}>
                  {busy
                    ? "正在保存…"
                    : editingAnniversary
                      ? "保存修改"
                      : "保存纪念日"}
                </button>
              </form>
            ) : modal === "place" ? (
              <form key={editingPlace?.id || "new-place"} onSubmit={savePlace}>
                <label>
                  城市名
                  <input
                    name="city"
                    required
                    maxLength={60}
                    placeholder="例如：杭州"
                    defaultValue={editingPlace?.city}
                  />
                </label>
                <label>
                  到访日期
                  <input
                    name="visitDate"
                    type="date"
                    defaultValue={editingPlace?.visitDate || ""}
                  />
                </label>
                <label>
                  一句话说明
                  <textarea
                    name="description"
                    rows={2}
                    maxLength={500}
                    defaultValue={editingPlace?.description}
                    placeholder="这座城市最想记住的是什么？"
                  />
                </label>
                <div className="photo-picker">
                  <span>城市长卷成图</span>
                  {(placeImage ||
                    editingPlace?.image?.url ||
                    editingPlace?.panoramaImage) && (
                    <div className="photo-preview place-preview">
                      <img
                        src={
                          placeImage ||
                          editingPlace?.image?.url ||
                          editingPlace?.panoramaImage
                        }
                        alt="城市长卷预览"
                      />
                      {placeImage && (
                        <button
                          type="button"
                          onClick={() => {
                            ++placeSelection.current;
                            setPlaceImageBusy(false);
                            setPlaceImage("");
                          }}
                        >
                          <X size={16} />
                          {editingPlace ? "取消替换" : "移除"}
                        </button>
                      )}
                    </div>
                  )}
                  <label className="upload-photo place-upload">
                    <Camera size={20} />
                    {placeImageBusy
                      ? "正在处理图片…"
                      : editingPlace
                        ? "选择替换图片"
                        : "选择长卷图片"}
                    <input
                      type="file"
                      accept={PHOTO_ACCEPT}
                      disabled={busy || placeImageBusy}
                      onChange={choosePlaceImage}
                    />
                  </label>
                  <small>
                    单张最多 {MAX_IMAGE_MB} MB。推荐 7:1，允许 6:1 至 8:1；完整保留内容，手机可左右滑阅。
                    {editingPlace && "不选择新图会保留原长卷。"}
                  </small>
                </div>
                {formError && (
                  <p className="error" role="alert">
                    {formError}
                  </p>
                )}
                <button className="primary" disabled={busy || placeImageBusy}>
                  {placeImageBusy
                    ? "正在处理图片…"
                    : busy
                      ? "正在保存…"
                      : editingPlace
                        ? "保存足迹"
                        : "发布到足迹"}
                </button>
              </form>
            ) : (
              <form key={editing?.id || "new"} onSubmit={saveMemory}>
                <label>
                  给这一刻起个名字
                  <input
                    name="title"
                    required
                    maxLength={120}
                    defaultValue={editing?.title}
                  />
                </label>
                <label>
                  日期
                  <input
                    type="date"
                    name="date"
                    required
                    defaultValue={editing?.date || today()}
                  />
                </label>
                <label>
                  想记住的故事
                  <textarea
                    name="body"
                    required
                    rows={4}
                    maxLength={20000}
                    defaultValue={editing?.body}
                    placeholder="今天，我们…"
                  />
                </label>
                <div className="photo-picker">
                  <span>配一张照片</span>
                  {imageData ? (
                    <div className="photo-preview">
                      <img src={imageData} alt="待发布照片预览" />
                      <button
                        type="button"
                        onClick={() => setImageData("")}
                        aria-label="移除照片"
                      >
                        <X size={16} />
                        移除
                      </button>
                    </div>
                  ) : (
                    <label className="upload-photo">
                      <Camera size={20} aria-hidden="true" />
                      {memoryImageBusy ? "正在处理照片…" : "选择照片"}
                      <input
                        type="file"
                        accept={PHOTO_ACCEPT}
                        onChange={chooseImage}
                        disabled={busy || memoryImageBusy}
                      />
                    </label>
                  )}
                  {memoryImageError && (
                    <div className="error" role="alert">
                      {memoryImageError}
                      <button type="button" onClick={() => setMemoryImageError("")}>
                        不配图
                      </button>
                    </div>
                  )}
                  <small>支持 HEIC、HEIF、JPG、PNG、WebP，单张最多 {MAX_IMAGE_MB} MB</small>
                </div>
                <label>
                  归到哪一页
                  <select name="tag" defaultValue={editing?.tag || "烟火日常"}>
                    {["烟火日常", "小小幸福"].map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </label>
                <label className="checkbox">
                  <input
                    type="checkbox"
                    name="publicVisible"
                    defaultChecked={editing?.publicVisible ?? false}
                  />
                  同时设为公开可见
                </label>
                <label>
                  公开摘要
                  <textarea
                    name="publicSummary"
                    rows={2}
                    maxLength={500}
                    defaultValue={editing?.publicSummary}
                    placeholder="公开时，给访客看的简短内容"
                  />
                </label>
                <div className="form-hint">
                  <LockSimple />
                  默认只在两个人之间分享；勾选公开可见时需要填写公开摘要。
                </div>
                {formError && (
                  <p className="error" role="alert">
                    {formError}
                  </p>
                )}
                <button className="primary" disabled={busy || memoryImageBusy || !!memoryImageError}>
                  {memoryImageBusy
                    ? "正在处理照片…"
                    : busy
                      ? "正在保存…"
                      : "收藏这一刻"}
                  <Heart size={17} />
                </button>
              </form>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <Dialog.Root
        open={!!selected || memoryLoading || Boolean(memoryError)}
        onOpenChange={(o) => {
          if (!o) closeMemory();
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="overlay" />
          <Dialog.Content className="modal detail">
            <Dialog.Close className="close" aria-label="关闭回忆">
              <X />
            </Dialog.Close>
            {(!selected || memoryLoading) && (
              <div className="detail-body" aria-busy={memoryLoading}>
                <Dialog.Title>
                  {memoryLoading ? "正在打开回忆…" : "暂时打不开回忆"}
                </Dialog.Title>
                {memoryLoading ? (
                  <Dialog.Description className="sr-only">
                    正在加载回忆详情
                  </Dialog.Description>
                ) : (
                  <>
                    <Dialog.Description>{memoryError}</Dialog.Description>
                    <button
                      className="subtle-link"
                      onClick={() => retryActivityMemory((n) => n + 1)}
                    >
                      重试
                    </button>
                  </>
                )}
              </div>
            )}
            {selected && !memoryLoading && (
              <>
                {selected.image && (
                  <MemoryDetailPhoto
                    key={selected.id}
                    src={selected.image}
                    title={selected.title}
                    member={Boolean(user)}
                  />
                )}
                <div className="detail-body">
                  <div className="memory-byline">
                    <span className="meta">{selected.date}</span>
                    {user && (
                      <>
                        <span>{memoryAuthor(selected)} 写下</span>
                        {selected.publishedAt && (
                          <time dateTime={selected.publishedAt}>
                            发布于 {postTime(selected.publishedAt)}
                          </time>
                        )}
                      </>
                    )}
                  </div>
                  <Dialog.Title>{selected.title}</Dialog.Title>
                  <Dialog.Description className="story-body">
                    {user ? selected.body : selected.publicSummary}
                  </Dialog.Description>
                  <span className="tag">{selected.tag}</span>
                  {user && selected.published && (
                    <PostInteractions
                      key={selected.id}
                      module="memories"
                      id={selected.id}
                      title={selected.title}
                      user={user}
                      expanded
                    />
                  )}
                  <div className="detail-controls">
                    <button
                      disabled={stepping || (Boolean(homeDetail) && !memoryOrder.length)}
                      onClick={() => stepMemory(-1)}
                    >
                      <ArrowLeft />
                      上一篇
                    </button>
                    {user && (
                      <button
                        onClick={() => {
                          openEdit(selected);
                          closeMemory();
                        }}
                      >
                        编辑回忆
                      </button>
                    )}
                    <button
                      disabled={stepping || (Boolean(homeDetail) && !memoryOrder.length)}
                      onClick={() => stepMemory(1)}
                    >
                      下一篇
                      <ArrowRight />
                    </button>
                  </div>
                </div>
              </>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </Members.Provider>
  );
}
