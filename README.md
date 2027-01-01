# -clash-

Clash / Mihomo 分流覆写配置，只维护两个文件，二选一使用：

| 文件 | 适用 | 说明 |
| --- | --- | --- |
| [`Clash/Clash_mi.js`](./Clash/Clash_mi.js) | ClashBox / Clash Mi，smart 内核 | 覆写脚本：动态地区组、运营商组、近区自动、业务组统一排序，完全覆盖订阅自带组 |
| [`Clash/Clash_merge.yaml`](./Clash/Clash_merge.yaml) | Clash Verge 等，普通 mihomo 内核 | 静态覆写配置：地区组 + 运营商组 + 业务组，完整粘贴到全局扩展覆写配置 |

规则全部内联（显式域名 + GEOSITE），不依赖外部规则仓库；geodata 由 MetaCubeX/meta-rules-dat 经 jsdelivr 镜像每日自动更新。

## 导入

JS 版 raw 直链，ClashBox 中添加为覆写脚本后更新订阅（链接不用换，更新订阅拿新版）：

```text
https://raw.githubusercontent.com/CONHUE/-clash-/main/Clash/Clash_mi.js
```

YAML 版 raw 直链，或直接复制文件内容粘贴：

```text
https://raw.githubusercontent.com/CONHUE/-clash-/main/Clash/Clash_merge.yaml
```

注意：应用层「覆写 DNS」会盖在脚本之后，如日志出现脚本外 DNS，请在更多 → 覆写 → DNS 中关闭覆写或删掉多余 nameserver。

JS 版会清掉订阅自带的 `tproxy-port`/`redir-port`/`routing-mark` 及 listeners 里的 tproxy/redir 入站：那是 Linux 透明代理，需系统级网络权限，手机 TUN 模式下启动会报 `operation not permitted` 且与 TUN 冲突；YAML 版同理不要加这两项。

## 配置说明

### 规则组（JS 版）

- 顺序：一键代理 > 手动选择 > 近区自动 > 自动选择 > Muse > AI > YouTube > 媒体 > Google > GitHub > Telegram > Netflix > Spotify > TikTok > Steam > Apple > Microsoft > 运营商组 > 地区组 > 网络检测 > 国内直连。
- 每组选项顺序：近区自动 > 自动选择 > 其他地区 > 手动选择 > 中国移动 > 中国联通 > 中国电信 > 日本 > 香港 > 新加坡 > 台湾 > 韩国 > 美国 > 其余命名地区 > 国内直连，默认近区自动。
- 运营商组：按节点名识别移动/联通/电信（中文名、China Mobile/Unicom/Telecom、CMCC/CUCC/CTCC 等缩写，借鉴 DustinWin/BestCF 与 Sub-Store carriers 正则），无对应节点不建组、不进选项；与地区组不互斥，同一节点可同时进两组。YAML 版靠 filter 静态识别，无节点时需手动删组及对应选项。
- 图标：每组均有图标，QX-icons universal 为主，缺项（Steam/Apple/Microsoft/地区等）补 Koolson/Qure，运营商用 Orz-3/mini 客服号图标（10086/10010/10000），均经同一 jsdelivr 镜像基址；荷兰/西班牙/意大利/波兰/瑞士/瑞典无专属图标，用 Qure EU 通用图标，阿联酋/南非用 Asia/Africa Map。
- 近区自动：香港/台湾/日本/新加坡/韩国节点（及运营商命名节点）组成的 smart 池，tolerance 120 防频繁切换。
- 其他地区：认不出的地区节点兜底组。
- 手动选择：全组共用的单节点固定出口，账号登录类域名默认走这里防自动切 IP 触发风控，选稳一个节点后别再动。
- 更新订阅后核对各组选中项，客户端可能记住旧选择。

### DNS

- 国内域名走阿里 DoH，国外域名走 Cloudflare / Google DoH 且经默认代理组出站（DNS 出口与流量一致防风控），无 fallback（避免重复并行查询）；节点域名解析走订阅自带私有 DNS（JS 版自动保留合并，YAML 版需手动加，见文件内注释）+ 阿里兜底。
- fake-ip blacklist 模式（兼容客户端追加的 *.lan 等默认条目）：国内/私有/局域网/推送/NTP 域名给 real-ip，其余 fake-ip；两版 fake-ip 段、监听端口、测速地址、sniffer、NTP 已对齐。DNS 只监听 127.0.0.1，不暴露局域网。若默认代理组选 DIRECT，国外 DoH 可能不可达、国外域名解析会失败。
- sniffer 保守版：全局不覆盖目标、仅 HTTP 覆盖，TLS/QUIC 只嗅探不改写，减误判。
- 核心服务域名写显式 DOMAIN-SUFFIX，GEOSITE 只作长尾补充，避免 geodata 未下载时静默落兜底。

### 规则

- 广告域名 REJECT（显式域名 + GEOSITE category-ads-all）；与正片同域名的贴片广告域名层拦不了，误伤时按域名加直连白名单。
- 国内域名/IP 直连（GEOSITE + GEOIP cn，MATCH 前），其余走一键代理兜底；国外 QUIC（UDP 443）屏蔽强制回退 TCP，国内 QUIC 不受影响。

### 自定义（JS 版文件顶部）

| 变量 | 作用 |
| --- | --- |
| `USER_DIRECT_DOMAINS` | 直连域名后缀，默认空，如 `["example.com"]` |
| `USER_MEDIA_DOMAINS` | 走「媒体」组的域名 |
| `USER_FIXED_EXIT_DOMAINS` | 走「手动选择」固定出口的域名 |
| `USER_ENABLE_ADS_REJECT` | 广告拦截开关 |
| `MERGE_AIRPORT_RULES` | 是否合并订阅自带规则，默认关（整体覆盖） |
| `USE_SMART` | smart 组开关，默认开（需 smart 内核）；普通内核改 `false` 回退 url-test |
| `USE_COLLECTDATA` | smart 学习数据收集，默认关 |
| `LOG_LEVEL` | 日志级别，默认 `error` 只看严重错误；`info` 看连接/规则命中，`debug` 排查时临时开（应用层覆写可能盖过脚本） |

YAML 版自定义直连域名：在 `rules:` 顶部按注释示例加一行 `DOMAIN-SUFFIX` 规则。

### 自有域名本地直连

通用脚本看不到你的自有站点域名（它不在订阅配置里），无法自动识别。若自有站点打开变慢、或出现 400「普通 HTTP 请求被发送到了 HTTPS 端口」类错误，多半是该域名被走了代理节点。在客户端本地覆写规则里加一行直连即可（不要写进分享脚本，避免公开个人域名）：

```text
DOMAIN-SUFFIX,example.com,DIRECT
```

把 `example.com` 换成自己的域名后缀，保存后更新订阅/重启内核生效。JS 版自用副本也可填顶部 `USER_DIRECT_DOMAINS = ["example.com"]`，效果相同；分享前记得清空。

## 说明

通用配置，不含个人信息与推广。两个文件均为通用版，可自由分享；个性化域名请改 JS 顶部用户自定义区或 YAML 规则顶部示例。
