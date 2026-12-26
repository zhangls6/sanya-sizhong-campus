# Campus Open Suite — Development Log

## #1 [Maintainer] [Release] 2026-12-08 05:30
- Initial open-source release of **Campus Open Suite v1.0** Monorepo: cleanly separated into 8 modular packages (`contracts`, `art-engine`, `world-kits`, `avatar-studio`, `map-system`, `activities-system`, `community-system`, `minigames-system`, `workflow-tools`) + runnable `apps/demo-campus`, synchronized with `#768` physical glass optics and Workflow v3.3 quality gates.
- **Verified**: Gate 1 syntax & import check (`verify_demo3d.mjs`), open-source security/privacy scan (`hygiene_scan.mjs`), 11-case Workflow v3.3 selftest (`test_workflow_v33.mjs`), and live Headless GPU Chrome Gate 2 + Gate 3 (`check --campus=starter-template --all-gates`).
- **Unverified**: Production multi-user backend deployment with external SMTP/Feishu/Aliyun cloud credentials (config templates provided in `config/*.example.json`).


## #2 [Antigravity] [Release] 2026-12-09 01:06
- Workflow v4.0: SitePlanCompiler (site-plan/v1) 2D planar-partition -> watertight auto-curbs + 0.16s compile-site --overlay basemap alignment gate + full starter-template migration (SVG site + campus-blueprint/v2 buildings, 0 coplanar slabs)
- **Verified**: test_workflow_v33 23/23 PASS; check --campus=starter-template --all-gates PASS (VERIFY 148 files FAIL=0, LOGIC_GATE hardErrors=0, FLICKER_GATE coplanarH=0/0, HYGIENE 247 files violations=0, DROPIN errors=0); independent visual audit 7/7 APPROVED
- **Unverified**: none


## #3 [Codex] [Optimization] 2026-12-24 14:10
- 三亚四中：一楼食堂、两座楼梯、五层宿舍外廊和 90 个三位门牌（201–218 至 601–618），修正地图传送视角。联机改为 150ms 批量同步，增加静态资源压缩缓存与 ETag、异步分离皮肤存档、画质和省电联动、远端人物按距离简化与重复构件合批。
- **Verified**: 三亚四中完整门禁 PASS，控制台错误 0。90 个编号及图集坐标匹配，双梯一至六楼往返通过。本机 52 个客户端模拟移动后位置一致，40 个远端静立角色绘制由 400 次降至 40 次。本机 Chrome 同机位 DPR 1 对照：全景绘制 1346→535，食堂入口 481→191。
- **Unverified**: Render 免费实例的实际并发上限、iOS 和鸿蒙真机帧率与发热、独立实景比对评审。


## #4 [Codex] [综合楼一楼东廊] 2026-12-26 13:03
- 对照现场视频调整一楼东廊的靠背石凳、四盆绿植、矮墙方栏、首层柱面与地砖；补齐图书馆东窗横栅、白门、宣传栏、圆灯和卫生间门头。东楼梯与操场台阶保留原通行口。
- **Verified**: 本地 check --campus=sanya-sizhong --all-gates 通过，167 文件静态检查、场景逻辑、道路与防闪检查无错误。已查看游戏截图、实拍对照、6 张接缝和 6 张 4D 截图，控制台错误 0。
- **Unverified**: 宣传栏文字为示意；视频中白门的准确归属、楼梯旁实际开间尺寸待确认。未做独立评审、手机真机或多人压测，未发布。


## #5 [Codex] [综合楼一楼东廊] 2026-12-26 13:11
- 依据圈注补齐盆栽旁的短栏和灰砖收口柱，三盆绿植贴柱脚排布；短栏、石柱和盆栽使用同一处定位，保留台阶开口。
- **Verified**: check --campus=sanya-sizhong --all-gates 通过，167 个文件静态检查、场景逻辑、道路与防闪检查无错误；已核对前后同机位、实拍转角和台阶视角。
- **Unverified**: 未做真机或独立评审，未推送。
