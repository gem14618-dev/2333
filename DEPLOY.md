# 个人部署指南

## 1. 服务器

一个人做，优先选：

- 境外轻量服务器（先避开备案，缺点是国内访问可能慢）
- 国内轻量服务器（访问快，但个人网站需要 ICP 备案，付费服务合规要自己确认）

配置 1 核 1G 就够，Node 24 或 Docker。

## 2. 域名与 HTTPS

- 买个便宜域名（.com/.cn 都行）
- 用 certbot 签免费证书
- Nginx 反代 8787，只开 443

## 3. 配置

```bash
cp .env.production.example .env.production
# 填 WATCHA_API_KEY / WATCHA_ENTITLEMENT_ID
# SECURE_COOKIES=1
```

## 4. 启动

```bash
docker compose up -d --build
docker compose logs -f
```

数据在 `proofmeter-data` volume，重建容器不丢。

## 5. 备份

```bash
./deploy/backup.sh /data/proofmeter.db /backup/proofmeter-$(date +%F).db
```

cron 每天跑一次，至少留 7 天。

## 6. 上线前检查

- [ ] HTTPS 正常，`SECURE_COOKIES=1`
- [ ] 爱猹收正式商品 `active`，价格档位正确
- [ ] 支付宝签约、收款账号已绑定
- [ ] 应用访问地址已填（否则可能限额）
- [ ] 用非收款账号真实付一笔，权益 `granted`
- [ ] `legal/` 里的运营者、邮箱已替换
- [ ] 退款说明、客服邮箱写在页面上
- [ ] 备份跑过一次

## 7. 一个人运营的建议

- 不承诺 7×24 客服，写清“3 个工作日内回复”
- 退款按 `legal/refund.html` 执行，别拖
- 收入按月记账、申报个税
- 不卖没实现的功能（比如团队版）
