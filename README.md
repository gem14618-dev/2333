# ProofMeter 个人盈利版

**AI 用量账本 · 对账 · 个人收款**

> 没有模拟收银台、没有演示数据、没有 localStorage 账本。  
> 缺支付配置直接拒绝启动。

## 这是什么

一个可以一个人运营的付费工具：

- 用户注册后记账（模型、调用方、tokens、金额、备注）
- 服务端哈希链，改一笔就断
- 免费 500 笔/月，专业版不限
- 爱猹收真实支付宝收款，支付后自动开通
- 对账单、分账、CSV 导出

## 为什么适合个人做

- 不需要团队，不需要客服系统，一个人能维护
- 订阅制，¥10/月，边际成本低
- 面向 AI 应用开发者、外包工作室、多 Agent 团队
- 收款走爱猹收/支付宝，不用自己搭支付

## 启动

```bash
cp .env.production.example .env.production
# 填 WATCHA_API_KEY、WATCHA_ENTITLEMENT_ID
npm start
```

没有支付配置：

```text
[ProofMeter] 缺少 WATCHA_API_KEY 或 WATCHA_ENTITLEMENT_ID。
[ProofMeter] 个人版不提供模拟支付，请先在 .env.production 配置正式参数。
```

> 本地预览可临时设 `ALLOW_UNCONFIGURED=1`，站点能启动但升级按钮提示“支付未配置”；正式上线必须填 Key 并设为 `0`。当前 Windows 稳定运行配置见 `DEPLOY_LOCAL.md`。

## 定价（建议）

| 档位 | 价格 | 说明 |
| --- | --- | --- |
| 免费 | ¥0 | 500 笔/月 |
| 月卡 | ¥10 | 不限笔数 |
| 季卡 | ¥27 | 约 9 折 |
| 年卡 | ¥99 | 约 8 折 |

档位在爱猹收商品配置页设置，代码不写死金额。收入测算见 `MONETIZATION.md`。

## 个人运营要准备

1. 实名支付宝 / 爱猹收账号，完成签约与收款绑定
2. 一台服务器 + 域名（境外服务器可先避开备案，境内需自行确认备案要求）
3. HTTPS 证书
4. 替换 `legal/` 里的运营者和联系邮箱
5. 收入自行申报个税，退款规则写清楚

## 部署

最快：把代码传 GitHub，用 Render 免费 Blueprint 一键部署（不用信用卡），详见 `RENDER_DEPLOY.md`。  
也可以 Docker：`docker compose up -d --build`，见 `DEPLOY.md`。

## 文档

- `DEPLOY.md`：部署与上线检查
- `DEPLOY_LOCAL.md`：Windows 本机稳定运行（守护、自启、备份）
- `INTEGRATION.md`：爱猹收正式环境接入
- `MONETIZATION.md`：定价、成本、收入测算
- `legal/`：服务条款、隐私、退款模板

## 技术

Node 24 + SQLite + 原生 http，零 npm 依赖；Docker 一条命令部署。
