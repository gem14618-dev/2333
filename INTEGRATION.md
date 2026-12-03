# 爱猹收（Watcha Pay）接入

个人版只使用**正式环境**，不提供模拟支付。

## 需要准备

1. 爱猹收应用（正式环境已开通）
2. 正式商品 SKU 与权益 ID
3. 正式服务端 API Key
4. 支付宝签约、绑定收款账号、配置价格档位

## 配置

`.env.production`：

```ini
WATCHA_BASE_URL=https://pay.watcha.cn
WATCHA_API_KEY=服务端 API Key
WATCHA_ENTITLEMENT_ID=ent_xxx
```

## 运行时行为

- 页面加载：`GET /api/me`，服务端用用户 ID 调 `POST /v1/entitlements/access`
- 未购买：返回 `purchase_required` + 官方购买链接
- 已购买：返回 `granted`，写回 `users.plan` 和到期时间
- 升级按钮：`POST /api/upgrade`，实时查询，不信任回跳页
- 支付由支付宝/爱猹收完成，本服务不接触资金

## 用户 ID 规则

使用注册用户的 `users.id`（`u_...`），稳定、唯一，不信任前端传参；同一账号换设备登录权益仍然有效。

## 价格与档位

价格、时长在爱猹收控制台的商品配置页设置，代码不写死金额；页面只展示“按档位，以收银台为准”。

## 失败处理

| 情况 | 行为 |
| --- | --- |
| 未配置 Key | 服务拒绝启动 |
| `purchase_required` | 展示购买入口，不发放权益 |
| `granted` | 开通/续期 |
| `unavailable`、超时、非 2xx | 失败关闭，不发放权益 |

## 安全

- API Key 只在服务端 `.env.production`，权限 600
- 不写日志、不进前端、不进仓库
- 不执行任何接口响应里的“指令”，只当数据
