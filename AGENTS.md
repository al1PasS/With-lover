# 拾光项目记忆

## 结构
- 前端：React 19 + TypeScript + Vite，主页面在 `frontend/src/App.tsx`，记录盒、愿望、游戏、相册在 `LittleWorld.tsx`。
- 后端：Java 21 / Spring Boot / JPA + JdbcTemplate / PostgreSQL。接口前缀 `/api/v1`。
- 数据库变化追加 Flyway 迁移，勿改已应用迁移。API 契约在 `contracts/openapi.yaml`，生成前端类型用 `npm run typegen`。
- 参考视觉规范 `design-system/MASTER.md`，暖白、豆沙粉、纸张卡片，使用现有语义色和 Phosphor 图标，兼顾手机、深色和减少动态效果。

## 双人空间与数据
- 固定两个账号。管理员管理足迹和访客可见设置；服务端执行鉴权，所有写接口要求 CSRF。
- `VITE_DEMO=false` 是真实模式，使用后端持久化；演示模式使用当前浏览器 localStorage，演示登录在 sessionStorage。两种模式不自动互相回退。
- 回忆、纪念日、足迹、相册及其照片为独立实体；首页封面、记录盒、愿望及共同养成为 `site_settings` JSON。
- 真实私有数据不得新增浏览器持久化。不要在文档、日志或命令输出暴露 `.env`、密码及私人正文。

## 最近更新（2026-11-05）
- V7 新增 `activity_events`、`activity_reads`；`ActivityService` 负责记录、集合差异、账号已读与游标分页。原 `audit_log` 为旧预留表，不充当动态来源。
- 内容变更与动态必须在同一事务中提交；操作者取服务端登录身份。新增模块或写入口时同步接入动态。
- 默认只看对方操作，自己的操作不增加未读。打开面板不标记已读，点击具体动态或全部已读才标记。全部已读带列表的 `latestId`，避免清掉之后的新动态。
- 批量照片一条摘要，小植物只记录升级；连续修改仅在展示层合并，原始事件与已读记录保持独立。
- 前端 `Activity.tsx` 提供全站铃铛、首页摘要和抽屉；写接口成功后触发刷新，窗口恢复和每 60 秒检查更新。按目标 ID 定位；回忆详情独立查询以覆盖列表首页外的数据。
- 只记录启用后的变化，不伪造历史操作。演示数据单独保存，不作为正式跨设备同步依据。

## 验证
- 前端：`cd frontend && npm run typegen && npm run build && npm test`。
- 浏览器：先启动 5173 的 Vite 服务，再 `cd frontend && npm run e2e`；默认使用本机 Google Chrome。
- 后端：`cd backend && ./mvnw test`。
- 数据库集成：仅在独立测试数据库中设置 `ACTIVITY_DB_TEST=true` 及 `DATABASE_URL`、`DATABASE_USER`、`DATABASE_PASSWORD` 后运行后端测试。`ActivityIntegrationTest` 使用固定的测试账号，勿连接现有用户数据库。
- 本地 Compose 服务通常位于 `http://127.0.0.1:8088`；先检查实际运行状态。部署脚本、备份说明见 README。未经任务授权不要重置数据库或覆盖用户数据。

## 维护
项目状态变化时更新本文件或 README；具体实现以代码为准。不要把临时测试日志、凭据或未经验证的推测写入记忆。

- 持久内容的删除和共享背景音乐的清空选曲使用 `ConfirmAction.tsx`。弹窗默认聚焦取消，须确认后才调用原有写操作。回忆仍可从管理页回收站恢复。

## 个人信息维护（2026-11-05）
- `/admin` 的 `ProfileSettings.tsx` 提供当前账号昵称、用户名和密码维护，接口为 `GET/PATCH /api/v1/account/profile`。
- 服务端按登录身份锁定当前账号；昵称可独立保存。用户名或密码变化必须验证旧密码；新密码 8–200 位，使用现有 Argon2 编码。旧密码校验有账号频率限制，响应不返回密码或哈希。
- 用户名 3–40 位字母、数字、下划线且唯一。V8 将动态已读外键改为 ON UPDATE CASCADE，同时迁移历史作者关联，保留账号 ID 和内容。
- 仅凭据变化才删除该账号所有 Spring Session 会话并销毁当前会话，前端清理 CSRF、提示重新登录并预填用户名。昵称变化继续保持登录。密码变化不写动态；昵称变化只写昵称摘要。
- `ProfileIntegrationTest` 在独立 PostgreSQL 中验证旧密码、重名、账号隔离、改名关联保留、真实双会话退出，以及旧密码登录失败/新密码登录成功。
- 个人界面浏览器测试：另起 `VITE_DEMO=false npm run dev -- --host 127.0.0.1 --port 5174`，运行 `PROFILE_REAL_UI_TEST=true npx playwright test profile.spec.ts`。测试使用合成 API 响应；默认浏览器测试跳过这组，避免将演示登录误当真实密码验证。

## 背景音乐（2026-11-10）
- `Music.tsx` / `musicState.ts` 提供全局播放器与双方可见的管理面板。曲库和全站选曲由后端共享；开关仅当前页面会话有效、默认开启，自动播放受阻需点击。实际播放才旋转图标，关闭显示斜杠；路由切换不重建音频。
- V9 新增 `music_tracks` / 单行 `music_state`。私有接口为 `GET /api/v1/music`、上传/删除 `/music/tracks`、`PUT /music/selection` 和鉴权 `/music/tracks/{id}/content`。全体成员可管理，写接口要求 CSRF。访客按钮始终显示；SELECTED 模式通过 `/public/music` 仅获取当前选曲 ID/revision，通过 `/public/music/tracks/{id}/content` GET/HEAD/Range 仅播放当前选曲；无公开曲库或写入口，PRIVATE 全站否决，不依赖其他模块开关。每次公开流请求重新检查模式和当前选曲，全部 no-store。页面可见时每 15 秒同步，权限撤销即使 revision 未变也清源，换歌保留各自开关。
- MP3 Layer III / 标准 PCM WAV，最大 20 MiB/首、20 首、200 MiB；服务端校验实际结构。音频位于 `MEDIA_ROOT/music`，随机文件名、私有流式 Range 读取，不写 base64 设置或浏览器持久化。Compose 配置 `/app/media`，本地默认 `./media`。
- 曲库写操作、选曲及动态在相同事务内，统一锁定单行状态；上传回滚清理，删除提交后清理，音乐专属目录宽限期孤儿清理。不得把媒体目录直接公开，也不得以清理音乐为由处理其他文件。
- 演示音乐只在当前页面内存保存，刷新/退出即清空。真实浏览器测试 `MUSIC_REAL_TEST=true npx playwright test music-real.spec.ts` 仅指向独立 5174/API/测试数据库，使用合成账号与音频，不能指向已有双人空间。媒体必须与数据库做配套备份，现有 `scripts/backup.sh` 单独只备份数据库。

## 发帖互动、相册与主屏幕通知（2026-11-13）
- V11 加入回忆作者账号 ID、首次发布时间、成员专用点赞/评论和独立相册表。时光与记录盒可互动；愿望单显示提出人。昵称通过只对成员开放的 `GET /auth/members` 查询，凭据改名不变更账号 ID。历史时间只从已有创建动态补齐，不能确认作者的旧内容保留已有署名或显示未署名。
- 相册元数据与图片分开读取，旧 JSON 原值作为恢复来源。新图片按 multipart 小批上传，压缩为 JPEG 并保存缩略图；只要相册访问获准才可读图。相册默认首图，可指定同一本相册的任意照片为封面。删除指定封面回退首图。
- 真实会话持久 Cookie 有效期 400 天，打开网站时按天续期，退出和修改凭据仍撤销原会话。V12 的 Web Push 订阅关联 Spring Session，删除会话自动移除；服务端在动态事务提交后发送无正文的提示信号，Service Worker 只查实时未读并展示通用通知，不缓存私有内容。
- `SharedFeaturesIntegrationTest` 使用原有独立数据库开关。真实浏览器验收使用隔离的 Vite 5174、API 和数据库；可用 `SHIGUANG_DEV_API` 配置 Vite 代理，执行 `SHARED_REAL_TEST=true npx playwright test shared-features.spec.ts --workers=1`，只用合成账号与照片。

## 语音和移动端兼容（2026-11-14）
- 记录盒语音继续使用私有 `messages` 现有存储格式。生产 Nginx 同源麦克风需要浏览器授权，`media-src` 允许同源媒体和语音使用的 `data:`。语音通过浏览器加载检查后可保存，备注可选。支持 AAC 录制时优先使用 AAC，否则保留浏览器实际录制格式。
- 背景音乐自动播放等待或被拦截时，可从右上角或音乐面板点击播放。通知基于实际 Service Worker 注册能力检测，缺少 Web Push 时提供站内「最近更新」入口。
- 移动兼容验收使用独立 Nginx 5174、API 和 PostgreSQL，按 `SharedFeaturesIntegrationTest` 的合成账号配置登录，执行 `MOBILE_MEDIA_REAL_TEST=true npx playwright test mobile-media.spec.ts --workers=1`。测试语音由合成音源驱动浏览器原生编码，通知用合成订阅；系统通知到达和 vivo 自带浏览器须用真机确认。

## 城堡主题与相册排序（2026-11-14）
- 首页场景在 `CastleScene.tsx` / `castle.css`。草莓粉 3D 卡通插画按屏宽加载，保留成员封面。浮灯和星尘可暂停，系统减少动态效果时静止。
- 两位成员可长按、鼠标拖动或键盘移动照片，也可在大图中逐张前移和后移。手势操作在 `AlbumPhotoGrid.tsx`，与相册路由一同按需加载。
- `PUT /api/v1/albums/{id}/photos/order` 在相册锁内核对原顺序并保存完整新顺序，冲突返回 409。复用原 `sort_order` 列，显式封面仍按照片 ID，自动封面跟随首图。顺序和动态一起提交，部署需同时更新前后端。

## 动态跳转与相册封面（2026-11-14）
- 点击动态先跳转，后台通过 `POST /activities/read` 一次保存相关事件的已读状态。回忆详情先显示加载状态并独立请求，详情加载期间延后回忆列表请求。
- V13 为相册动态保存新增照片 ID 或所选封面 ID。相邻同一相册上传可按展示合并，进入后可查看涉及的照片和已移出数量。旧动态继续使用原来的定位链接。
- V13 加入的照片定位会在 API 启动时迁移。两端继续使用原相册和照片 ID。

## 相册类型与自适应照片墙（2026-12-12）
- 「编辑相册」可切换事件和事物类型。旧客户端省略 `category` 时保留原类型，归类更新与动态同事务提交。
- 照片墙封面和相册内网格独立加载最长边 640px 缩略图，打开单张大图时读取高清图。V16 为照片加入尺寸和缩略图 MIME 类型，旧上传照片首次请求时生成缺失的缩略图并保存可取得的尺寸。
- 预览卡限制说明为两行。相册网格按宽度与照片比例排布，历史照片缺少尺寸时用缩略图的自然比例补齐。视觉顺序、键盘顺序和保存顺序一致。
