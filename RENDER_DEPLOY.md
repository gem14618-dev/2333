# Render 免费部署（白嫖版）

> 不需要信用卡。代价：实例 15 分钟没人访问会休眠，第一次打开慢 30–60 秒；SQLite 存在 `/tmp`，重启或重新部署会清空。
> 想把数据留住，看文末“升级持久化”。

## 1. 传代码到 GitHub

1. 注册/登录 GitHub（免费）
2. 新建仓库 `proofmeter`，Private 也行
3. 把 `ProofMeter-个人盈利版` 解压后的全部文件传到仓库根目录
   - 不要传 `.env.production`、`server/data/*.db`

## 2. Render 免费部署

1. 打开 <https://dashboard.render.com>，用 GitHub 登录
2. **New +** → **Blueprint**
3. 选仓库，Render 自动读根目录的 `render.yaml`（这个文件默认就是免费方案）
4. 填两个变量：
   - `WATCHA_API_KEY`：爱猹收正式服务端 Key
   - `WATCHA_ENTITLEMENT_ID`：`ent_...`
5. 点 **Apply**

等 2–5 分钟，状态变 **Live**，拿到：

```text
https://proofmeter-xxxx.onrender.com
```

## 3. 回填应用地址

把这个域名填进爱猹收控制台的应用访问地址，否则可能触发收款限额。

## 4. 验证

打开：

```text
https://proofmeter-xxxx.onrender.com/api/health
```

看到 `{"ok":true,"configured":true,...}` 就行；再注册、升级、付一笔小额验证。

## 免费版的限制

- 15 分钟无访问休眠，冷启动慢
- 重新部署、实例重启，`/tmp` 里的 SQLite 会丢，账号和账本要重来
- 只适合演示、比赛、早期试用；真收费请升级

## 升级持久化（约 $7/月）

1. 把仓库里的 `render.yaml` 换成 `render.paid.yaml` 的内容（或重命名）
2. 重新 Apply
3. 它会挂 1GB 磁盘到 `/var/data`，数据不再丢

## 常见问题

| 现象 | 原因 |
| --- | --- |
| 部署失败：缺少 WATCHA_API_KEY | Blueprint 变量没填，去 Environment 补 |
| 打开一直在转 | 免费实例冷启动，等 1 分钟 |
| 注册后过一会账号没了 | 实例重启，`/tmp` 数据被清 |
| 登录后立刻退出 | 必须用 `https://` 域名访问 |
