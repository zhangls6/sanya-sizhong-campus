# 三亚市第四中学 3D 校园漫游 · 0 元永久公网部署指南（方案 B）

本指南帮助你将本地已建好的 **三亚市第四中学 3D 多人联机校园** 免费部署到云容器平台（推荐 **Render.com 新加坡节点**，离海南物理距离近、原生支持固定 HTTPS + WebSocket 实时联机，且自带 Gzip 提速与 25 秒心跳保活）。

> **开源协议提醒**：本项目基于开源引擎 `campus-open-suite`（非商用 · 强共享 · 反垄断协议 v1.1）构建，部署至公网须保持开源、保留原仓库署名与 `LICENSE`，仅限个人学习与非营利校友/校园共创。

---

## 第一步：推送代码到你的 GitHub 仓库

1. 打开 https://github.com/new 创建一个新的 **Public（公开）** 仓库（例如命名为 `sanya-sizhong-campus`）。
2. 在本机 PowerShell 中进入 `D:\campus-open-suite`，把 `origin` 改成你的新仓库并推送（以下命令请替换 `<你的GitHub用户名>`）：

```powershell
Set-Location D:\campus-open-suite
git remote rename origin upstream
git remote add origin https://github.com/<你的GitHub用户名>/sanya-sizhong-campus.git
git add -A
git commit -m "feat: add Sanya No.4 Middle School 3D multiplayer campus & cloud deploy config"
git push -u origin main
```

---

## 第二步：Render.com 一键 0 元部署（约 2 分钟）

1. 用 GitHub 账号登录 https://dashboard.render.com （无需绑国内信用卡即可创建免费 Web Service）。
2. 点击右上角 **New +** → 选择 **Blueprint**（或直接选 **Web Service**）。
3. 选中你刚推送的 `sanya-sizhong-campus` 仓库：
   - 平台会自动识别根目录的 `render.yaml`（新加坡节点 `singapore` + `Dockerfile` + `/healthz` 健康检查 + `Free` 免费套餐）。
4. 点击 **Apply / Deploy**，等待约 60–90 秒构建完成，你就会拿到一个**永久固定公网 HTTPS 链接**，形如：
   `https://sanya-sizhong-campus.onrender.com`
5. 把这个链接直接发进微信群或生成二维码，**电脑/手机/微信点开即可实时多人同屏联机、聊天、换穿四中校服、逛操场/穿楼通道/双联篮球场/宿舍楼/正后门！**

---

## 第三步（可选）：防止免费实例 15 分钟无访问休眠

Render 免费版如果连续 15 分钟没人打开，容器会进入休眠（下一次打开需要唤醒约 30 秒）。
想让同学白天随时秒开，可以免费注册一个监控唤醒服务（如 https://uptimerobot.com 或 https://cron-job.org ）：
- 新建一个 HTTP(S) 监控任务，URL 填：`https://<你的域名>.onrender.com/healthz`
- 间隔设为 **每 10 分钟** Ping 一次，即可白天保持常驻热启动。
