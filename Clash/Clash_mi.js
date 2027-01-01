function main(config) {

  // ================================================================
  // Clash Mi / Mihomo 通用分流覆写脚本
  // 规则内联（显式域名 + GEOSITE），不依赖外部规则仓库。
  // ================================================================
  // 用户自定义区：个性化域名集中在此，按需修改，下方逻辑不用动。
  // ================================================================

  var USER_DIRECT_DOMAINS = [];                        // 直连域名后缀，如 ["example.com"]
  var USER_MEDIA_DOMAINS = ["twimg.com"]; // 走「媒体」组
  var USER_FIXED_EXIT_DOMAINS = ["accounts.google.com", "myaccount.google.com"]; // 走「手动选择」固定出口，防自动切 IP 触发风控
  var USER_ENABLE_ADS_REJECT = true;                   // 广告拦截开关
  var USER_ADS_SUFFIXES = ["doubleclick.net", "googlesyndication.com", "googleadservices.com"];
  var USER_ADS_DOMAINS = ["adservice.google.com"];
  // 机场规则合并开关：false=机场 rules/rule-providers 整体覆盖（默认）；
  // true=机场规则追加在脚本规则之后（MATCH 之前）、rule-providers 合并
  // 且同名 key 以脚本为准。机场规则质量不可控，默认不合并。
  var MERGE_AIRPORT_RULES = false;
  var USE_SMART = true; // smart 组开关，默认开（需 smart 内核）；普通内核改 false 回退 url-test
  var USE_COLLECTDATA = false; // smart 学习数据收集，默认关（写盘耗电），需要时改 true
  var LOG_LEVEL = "error"; // 日志级别：error 只看严重错误（默认）；info 看连接/规则命中；warning 只看故障；debug 排查时临时开
  // ================================================================

  var SCRIPT_VERSION = "2.2.7";

  // 规则/geo/图标镜像基址：jsdelivr 不稳定地区换这一处即可（URL 值不变）。
  var RULE_MIRROR_BASE = "https://cdn.jsdelivr.net/gh/";
  // Muse 组图标：QX-icons 仓库现成 Clash 图标（Muse from Meta，
  // 512px），来源 chenran71ran-oss/QX-icons icons/clash/universal。
  var CLAUDE_ICON_URL = RULE_MIRROR_BASE +
    "chenran71ran-oss/QX-icons@main/icons/clash/universal/Claude-uni-v2.png";

  // 合并开关用：先存机场原始规则，覆盖前捕获。
  var airportRules = Array.isArray(config["rules"]) ? config["rules"].slice() : [];
  var airportRuleProviders = (config["rule-providers"] && typeof config["rule-providers"] === "object")
    ? config["rule-providers"] : {};
  // 私有 DNS 保留：订阅自带节点域名解析服务器/policy 不被整段覆盖冲掉
  // （hosts 在顶层、脚本不触碰，天然保留）。
  var originalDns = (config["dns"] && typeof config["dns"] === "object") ? config["dns"] : {};
  var preservedProxyServerNameserver = originalDns["proxy-server-nameserver"];
  var preservedProxyServerPolicy = originalDns["proxy-server-nameserver-policy"];

  // Smart 组仅 vernesong 系内核支持（JS 覆写环境拿不到内核版本，
  // 无法运行时探测，开关即正解，见顶部 USE_SMART，默认开）。
  // forceUrlTest：仅当组实际带 use（proxy-providers）时回退 url-test——
  // smart+use 的 provider 节点延迟探测未经实机验证；纯 proxies 的组
  // 即使订阅里有 provider 也保持 smart。
  function applyAutoSelection(group, forceUrlTest) {
    group.url = "https://www.gstatic.com/generate_204";
    group.timeout = 5000;
    group.tolerance = 120;
    group["max-failed-times"] = 3;
    group["expected-status"] = 204;
    if (USE_SMART && !forceUrlTest) {
      group.type = "smart";
      group["uselightgbm"] = true;
      group["collectdata"] = USE_COLLECTDATA;
      group.interval = 300;
      group.lazy = true;
    } else {
      group.type = "url-test";
      group.interval = 300;
      group.lazy = true;
      delete group["uselightgbm"];
      delete group["collectdata"];
    }
    return group;
  }

  // ================================================================
  // 1. Basic configuration
  // ================================================================

  config["mixed-port"] = 7890;

  config["mode"] = "rule";

  config["unified-delay"] = true;

  config["tcp-concurrent"] = true;

  config["log-level"] = LOG_LEVEL;

  config["ipv6"] = false;

  config["allow-lan"] = false;

  // strict 保留；纯手机端可改 off 省电。
  config["find-process-mode"] = "strict";

  config["keep-alive-interval"] = 60;

  config["keep-alive-idle"] = 120;

  config["disable-keep-alive"] = false;

  // 业务规则集是单行 GEOSITE，geosite.dat 没下到就静默落 MATCH，故指镜像每日更新。
  // jsdelivr 保留；不稳定地区可换镜像（rule-providers 加 proxy
  // 字段有循环依赖风险，未采用）。
  config["geo-auto-update"] = true;

  config["geo-update-interval"] = 24;

  config["geox-url"] = {
    "geoip": RULE_MIRROR_BASE + "MetaCubeX/meta-rules-dat@release/geoip.dat",
    "geosite": RULE_MIRROR_BASE + "MetaCubeX/meta-rules-dat@release/geosite.dat",
    "mmdb": RULE_MIRROR_BASE + "MetaCubeX/meta-rules-dat@release/country.mmdb"
  };

  // ================================================================
  // 2. Profile
  // ================================================================

  config["profile"] = {

    "store-selected": true,

    "store-fake-ip": true

  };

  // ================================================================
  // 3. DNS
  // ================================================================

  config["dns"] = {

    "enable": true,

    // 只监听本机：allow-lan 不管 DNS 端口，0.0.0.0 会暴露到局域网；
    // TUN dns-hijack 在内核内转发，不依赖对外监听。
    "listen": "127.0.0.1:1053",

    "prefer-h3": false,

    "ipv6": false,

    "enhanced-mode": "fake-ip",

    "fake-ip-range": "198.18.0.1/16",

    "fake-ip-filter-mode": "blacklist",

    "fake-ip-filter": [
      "+.lan",
      "+.local",
      "localhost",
      "+.home.arpa",
      "+.push.apple.com",
      "mesu.apple.com",
      "swscan.apple.com",
      "captive.apple.com",
      "connectivitycheck.gstatic.com",
      "connectivitycheck.android.com",
      "www.msftconnecttest.com",
      "www.msftncsi.com",
      "+.pool.ntp.org",
      "time.apple.com",
      "geosite:private",
      "geosite:cn"
    ],

    "default-nameserver": [

      "223.5.5.5"

    ],

    "nameserver": [

      "https://dns.alidns.com/dns-query"

    ],

    // 国外 DoH 经「一键代理」出站；若该组选 DIRECT，国外 DoH 可能不可达，
    // 届时国外域名解析会失败——选直连前知晓此权衡。
    "nameserver-policy": {

      "geosite:cn": [

        "https://dns.alidns.com/dns-query"

      ],

      "geosite:private": [

        "https://dns.alidns.com/dns-query"

      ],

      "geosite:geolocation-!cn": [

        "https://cloudflare-dns.com/dns-query#一键代理",
        "https://dns.google/dns-query#一键代理"

      ]

    },

    "proxy-server-nameserver": [

      "https://dns.alidns.com/dns-query"

    ],

    "direct-nameserver": [

      "https://dns.alidns.com/dns-query"

    ],

    // 不加 fallback：与 nameserver-policy 同为国外 DoH 时只会重复并行查询。
    // 若删掉 policy 或换不可信 nameserver，再加与 policy 不同的 fallback 服务器作兜底。

  };

  // 私有 DNS 合并：订阅自带服务器排前、阿里兜底，去重。
  // 订阅 policy/服务器的 #组名 若指向已被覆盖删除的机场组，mihomo 会把
  // 不存在的代理名当网卡名，查询走错出口；只保留脚本自建组/DIRECT/RULES，
  // 其余剥掉 #组名（保留 &ecs 等参数），服务器本身仍保留。
  (function mergePrivateDns() {
    var allowedDnsProxy = { "一键代理": true, "手动选择": true, "近区自动": true,
      "自动选择": true, "国内直连": true, "DIRECT": true, "RULES": true };
    function sanitizeDnsServer(v) {
      if (typeof v !== "string") return v;
      var hash = v.indexOf("#");
      if (hash < 0) return v;
      var base = v.slice(0, hash);
      var params = v.slice(hash + 1).split("&").filter(function (p) { return p; });
      if (params.length && params[0].indexOf("=") < 0 && !allowedDnsProxy[params[0]]) {
        params.shift();
      }
      return params.length ? base + "#" + params.join("&") : base;
    }
    var preserved = (Array.isArray(preservedProxyServerNameserver)
      ? preservedProxyServerNameserver
      : (preservedProxyServerNameserver ? [preservedProxyServerNameserver] : []))
      .map(sanitizeDnsServer);
    var merged = preserved.concat(["https://dns.alidns.com/dns-query"])
      .filter(function (v, i, a) { return v && a.indexOf(v) === i; });
    config["dns"]["proxy-server-nameserver"] = merged;
    if (preservedProxyServerPolicy && typeof preservedProxyServerPolicy === "object") {
      var policy = {};
      Object.keys(preservedProxyServerPolicy).forEach(function (key) {
        var val = preservedProxyServerPolicy[key];
        var list = (Array.isArray(val) ? val : [val]).map(sanitizeDnsServer)
          .filter(function (v) { return v; });
        if (list.length) policy[key] = list;
      });
      if (Object.keys(policy).length > 0) {
        config["dns"]["proxy-server-nameserver-policy"] = policy;
      }
    }
  })();

  // ================================================================
  // 4. TUN
  // ================================================================

  // 手机 TUN 模式：清掉订阅可能带的 Linux 透明代理入站。
  // TProxy/redir 需 CAP_NET_RAW/CAP_NET_ADMIN 等 Linux 权限，
  // 手机应用沙箱无此权限，启动会报 operation not permitted，
  // 且 mihomo 官方口径 TProxy 与 TUN 不能同时开。
  // routing-mark 是 TProxy/策略路由配套的出站标记，一并清掉。
  delete config["tproxy-port"];
  delete config["redir-port"];
  delete config["routing-mark"];
  if (Array.isArray(config["listeners"])) {
    config["listeners"] = config["listeners"].filter(function (listener) {
      var type = listener && typeof listener["type"] === "string"
        ? listener["type"].toLowerCase() : "";
      return type !== "tproxy" && type !== "redir";
    });
  }

  config["tun"] = {

    "enable": true,

    "device": "ClashMi",

    "stack": "mixed",

    "dns-hijack": [

      "any:53",

      "tcp://any:53"

    ],

    "auto-route": true,

    "auto-detect-interface": true,

    "strict-route": true,

    "mtu": 1400,

    "inet4-address": [

      "172.19.0.1/30"

    ],

    "auto-redirect": false,

    "disable-icmp-forwarding": true

  };

  // ================================================================
  // 5. Sniffer
  // ================================================================

  config["sniffer"] = {

    "enable": true,

    "parse-pure-ip": true,

    "force-dns-mapping": true,

    "override-destination": false,

    "sniff": {

      "HTTP": {

        "ports": [

          80,
          "8080-8880"

        ],

        "override-destination": true

      },

      "TLS": {

        "ports": [

          443,
          8443

        ]

      },

      "QUIC": {

        "ports": [

          443,
          8443

        ]

      }

    },

    "skip-domain": [

      "+.push.apple.com",
      "+.mijia.cloud"

    ]

  };

  // ================================================================
  // 6. NTP
  // ================================================================

  config["ntp"] = {

    "enable": true,

    "write-to-system": false,

    "server": "time.apple.com",

    "port": 123,

    "interval": 30

  };

  // ================================================================
  // 7. Original airport proxies
  // ================================================================

  var originalProxies = Array.isArray(config["proxies"])
    ? config["proxies"]
    : [];

  // 信息节点（流量/到期/官网）不是真节点，不进自动池与地区组。
  function isInfoNode(name) {
    return /剩余|到期|过期|已用|总流量|官网|订阅地址|更新订阅|公告|客服|加群|网址|expire|traffic\s*(剩余|reset|info|:|：)|remaining|official\s*site/i.test(String(name));
  }

  // proxy-providers：节点由内核运行时载入，脚本枚举不到；有 provider 时
  // 完全覆盖订阅组后，自建自动/手动组用 use 引用 provider，不创建空组。
  // 已知架构限制：地区组/近区池只来自 proxies，纯 provider 订阅下
  // 地区分流缺失、业务组选项变少（auto/manual 靠 use 可选节点）。
  var proxyProviders = (config["proxy-providers"] && typeof config["proxy-providers"] === "object")
    ? Object.keys(config["proxy-providers"]) : [];
  var hasProviders = proxyProviders.length > 0;

  // 节点名与组名冲突（节点叫香港/AI/媒体等）：mihomo 不允许 proxy 与 group
  // 同名，节点加后缀重命名（组名是规则引用目标，改组影响更大）。
  var reservedGroupNames = {};
  ["一键代理","国内直连","AI","YouTube","Google","手动选择","GitHub","网络检测",
   "Netflix","Spotify","Steam","Telegram","TikTok","Apple","Microsoft","媒体",
   "Muse","⚠️订阅为空","近区自动","自动选择","香港","台湾","日本","新加坡","韩国","美国",
   "加拿大","英国","德国","法国","荷兰","澳大利亚","印度","俄罗斯","巴西",
   "土耳其","阿联酋","南非","西班牙","意大利","波兰","瑞士","瑞典","芬兰",
   "中国移动","中国联通","中国电信",
   "其他地区","DIRECT","REJECT","REJECT-DROP","PASS","COMPATIBLE","GLOBAL"].forEach(function (n) { reservedGroupNames[n] = true; });
  // 已有节点名 + 已重命名新名都参与冲突检查：已有「香港·节点」时
  // 「香港」改名须避开它，否则会被去重丢弃、丢真实节点。
  var existingNames = {};
  originalProxies.forEach(function (proxy) {
    if (proxy && proxy.name) existingNames[proxy.name] = true;
  });
  originalProxies.forEach(function (proxy) {
    if (proxy && proxy.name && reservedGroupNames[proxy.name] && !isInfoNode(proxy.name)) {
      var renamed = proxy.name + "·节点";
      var suffix = 2;
      while (reservedGroupNames[renamed] || existingNames[renamed]) { renamed = proxy.name + "·节点" + suffix; suffix++; }
      existingNames[renamed] = true;
      proxy.name = renamed;
    }
  });
  // 订阅自带组将被完全覆盖删除，节点改名无需同步机场组引用。

  var proxyNames = [];

  originalProxies.forEach(function(proxy) {

    if (proxy && proxy.name && !isInfoNode(proxy.name) && proxyNames.indexOf(proxy.name) < 0) {

      proxyNames.push(proxy.name);
    }

  });

  // 重名去重 + 信息节点剔除：信息节点不进 proxies（GLOBAL 也就不会含它），
  // 同名时真实节点优先、不被信息节点挤掉。mihomo 拒绝重名 proxy。
  var seenProxy = {};
  config["proxies"] = originalProxies.filter(function (proxy) {
    if (!proxy || !proxy.name || isInfoNode(proxy.name) || seenProxy[proxy.name]) return false;
    seenProxy[proxy.name] = true;
    return true;
  });

  if (proxyNames.length === 0 && !hasProviders && typeof console !== "undefined" && console.log) {
    console.log("[Clash_mi] 警告：订阅无可用节点（空订阅），流量将全部直连，请检查订阅。");
  }

  // 订阅自带 proxy-groups 不读取、不保留：完全覆盖（见组装处）。

  // ================================================================
  // 9. Icon CDN
  // ================================================================

  // 图标同镜像基址：QX-icons universal 为主（chenran71ran-oss/QX-icons
  // icons/clash/universal/*-uni-v2.png）；该目录无 Steam/Apple/Microsoft、
  // 地区与运营商图标，缺项补 Koolson/Qure IconSet/Color（经典策略组
  // 图标集），运营商用 Orz-3/mini 的客服号图标 10086/10010/10000。
  // 全部文件名经仓库清单核对、jsdelivr URL 逐个实测可达。
  var qxIconBaseURL = RULE_MIRROR_BASE +
    "chenran71ran-oss/QX-icons@main/icons/clash/universal/";
  var qureIconBaseURL = RULE_MIRROR_BASE +
    "Koolson/Qure@master/IconSet/Color/";
  var orzIconBaseURL = RULE_MIRROR_BASE +
    "Orz-3/mini@master/Color/";

  var groupIcons = {

    "一键代理": qxIconBaseURL + "GlobalSpeed-uni-v2.png",


    "AI": qxIconBaseURL + "ChatGPT-uni-v2.png",

    "YouTube": qxIconBaseURL + "YouTube-uni-v2.png",

    "Google": qxIconBaseURL + "Google-uni-v2.png",

    "手动选择": qxIconBaseURL + "GlobalSpeed-uni-v2.png",

    "GitHub": qxIconBaseURL + "GitHub-uni-v2.png",

    "网络检测": qxIconBaseURL + "Speedtest-uni-v2.png",

    "Netflix": qxIconBaseURL + "Netflix-uni-v2.png",

    "Spotify": qxIconBaseURL + "Spotify-uni-v2.png",


    "Telegram": qxIconBaseURL + "Telegram-uni-v2.png",

    "TikTok": qxIconBaseURL + "TikTok-uni-v2.png",












    "近区自动": qxIconBaseURL + "GlobalSpeed-uni-v2.png",

    "自动选择": qxIconBaseURL + "Speedtest-uni-v2.png",

    "媒体": qxIconBaseURL + "Emby-uni-v2.png",

    "Muse": CLAUDE_ICON_URL,

    "Steam": qureIconBaseURL + "Steam.png",

    "Apple": qureIconBaseURL + "Apple.png",

    "Microsoft": qureIconBaseURL + "Microsoft.png",

    "中国移动": orzIconBaseURL + "10086.png",

    "中国联通": orzIconBaseURL + "10010.png",

    "中国电信": orzIconBaseURL + "10000.png",

    "日本": qureIconBaseURL + "Japan.png",

    "香港": qureIconBaseURL + "Hong_Kong.png",

    "新加坡": qureIconBaseURL + "Singapore.png",

    "台湾": qureIconBaseURL + "Taiwan.png",

    "韩国": qureIconBaseURL + "Korea.png",

    "美国": qureIconBaseURL + "United_States.png",

    "加拿大": qureIconBaseURL + "Canada.png",

    "英国": qureIconBaseURL + "United_Kingdom.png",

    "德国": qureIconBaseURL + "Germany.png",

    "法国": qureIconBaseURL + "France.png",

    "荷兰": qureIconBaseURL + "EU.png",

    "澳大利亚": qureIconBaseURL + "Australia.png",

    "印度": qureIconBaseURL + "India.png",

    "俄罗斯": qureIconBaseURL + "Russia.png",

    "巴西": qureIconBaseURL + "Brazil.png",

    "土耳其": qureIconBaseURL + "Turkey.png",

    "阿联酋": qureIconBaseURL + "Asia_Map.png",

    "南非": qureIconBaseURL + "Africa_Map.png",

    "西班牙": qureIconBaseURL + "EU.png",

    "意大利": qureIconBaseURL + "EU.png",

    "波兰": qureIconBaseURL + "EU.png",

    "瑞士": qureIconBaseURL + "EU.png",

    "瑞典": qureIconBaseURL + "EU.png",

    "芬兰": qureIconBaseURL + "Finland.png",

    "其他地区": qureIconBaseURL + "Global.png",

    "国内直连": qureIconBaseURL + "Direct.png",

    "⚠️订阅为空": qureIconBaseURL + "Reject.png"

  };

  function getGroupIcon(name) {

    if (!groupIcons[name]) {

      return undefined;

    }

    return groupIcons[name];

  }

  // ================================================================
  // 11. Built-in targets
  // ================================================================

  var builtinTargets = {

    "DIRECT": true,

    "REJECT": true,

    "REJECT-DROP": true,

    "PASS": true,

    "COMPATIBLE": true,

    "GLOBAL": true

  };

  // 完全覆盖订阅组：不再识别/保留机场 basic 组（故障转移、机场
  // 自动组、全部节点等一律删除），proxy-groups 只含脚本自建组。

  // 规则全部内联（GEOSITE + 显式域名），不依赖外部规则仓库。
  config["rule-providers"] = MERGE_AIRPORT_RULES ? airportRuleProviders : {};

  // ================================================================
  // 21. Region detection
  // ================================================================

  var regionPatterns = {

    "香港": [

      /🇭🇰/,

      /香港/i,

      /(^|[^A-Za-z])HK([^A-Za-z]|$)/i,

      /(^|[^A-Za-z])HKG([^A-Za-z]|$)/i,

      /Hong\s*Kong/i,

      /HongKong/i

    ],

    "台湾": [

      /🇹🇼/,

      /台湾/i,

      /台灣/i,

      /(^|[^A-Za-z])TW([^A-Za-z]|$)/i,

      /(^|[^A-Za-z])TPE([^A-Za-z]|$)/i,

      /(^|[^A-Za-z])KHH([^A-Za-z]|$)/i,

      /(^|[^A-Za-z])TSA([^A-Za-z]|$)/i,

      /Taiwan/i,

      /Taipei/i

    ],

    "日本": [

      /🇯🇵/,

      /日本/i,

      /(^|[^A-Za-z])JP([^A-Za-z]|$)/i,

      /(^|[^A-Za-z])NRT([^A-Za-z]|$)/i,

      /(^|[^A-Za-z])HND([^A-Za-z]|$)/i,

      /(^|[^A-Za-z])KIX([^A-Za-z]|$)/i,

      /(^|[^A-Za-z])CTS([^A-Za-z]|$)/i,

      /(^|[^A-Za-z])FUK([^A-Za-z]|$)/i,

      /Japan/i,

      /Tokyo/i,

      /Osaka/i

    ],

    "新加坡": [

      /🇸🇬/,

      /新加坡/i,

      /(^|[^A-Za-z])SG([^A-Za-z]|$)/i,

      /(^|[^A-Za-z])SIN([^A-Za-z]|$)/i,

      /(^|[^A-Za-z])XSP([^A-Za-z]|$)/i,

      /Singapore/i

    ],

    "韩国": [

      /🇰🇷/,

      /韩国/i,

      /韓國/i,

      /(^|[^A-Za-z])KR([^A-Za-z]|$)/i,

      /(^|[^A-Za-z])ICN([^A-Za-z]|$)/i,

      /(^|[^A-Za-z])GMP([^A-Za-z]|$)/i,

      /(^|[^A-Za-z])PUS([^A-Za-z]|$)/i,

      /Korea/i,

      /Seoul/i

    ],

    "美国": [

      /🇺🇸/,

      /美国/i,

      /(^|[^A-Za-z])US([^A-Za-z]|$)/i,

      /\bUSA\b/i,

      /(^|[^A-Za-z])LAX([^A-Za-z]|$)/i,

      /(^|[^A-Za-z])SFO([^A-Za-z]|$)/i,

      /(^|[^A-Za-z])JFK([^A-Za-z]|$)/i,

      /(^|[^A-Za-z])SJC([^A-Za-z]|$)/i,

      /United\s*States/i,

      /^(?!.*\b(south|central)\b).*america/i,

      /Los\s*Angeles/i,

      /San\s*Jose/i,

      /New\s*York/i

    ],

    "加拿大": [

      /🇨🇦/,

      /加拿大/i,

      /Canada/i,

      /Toronto/i,

      /Vancouver/i,

      /Montreal/i

    ],

    "英国": [

      /🇬🇧/,

      /英国/i,

      /(^|[^A-Za-z])UK([^A-Za-z]|$)/i,

      /United\s*Kingdom/i,

      /England/i,

      /London/i,

      /Manchester/i

    ],

    "德国": [/🇩🇪/, /德国/i, /(^|[^A-Za-z])DE([^A-Za-z]|$)/i, /(^|[^A-Za-z])FRA([^A-Za-z]|$)/i, /Germany/i, /Frankfurt/i, /Berlin/i],

    "法国": [/🇫🇷/, /法国/i, /(^|[^A-Za-z])FR([^A-Za-z]|$)/i, /(^|[^A-Za-z])CDG([^A-Za-z]|$)/i, /France/i, /Paris/i],

    "荷兰": [/🇳🇱/, /荷兰/i, /(^|[^A-Za-z])NL([^A-Za-z]|$)/i, /(^|[^A-Za-z])AMS([^A-Za-z]|$)/i, /Netherlands/i, /Amsterdam/i],

    "澳大利亚": [/🇦🇺/, /澳大利亚/i, /澳洲/i, /(^|[^A-Za-z])AU([^A-Za-z]|$)/i, /(^|[^A-Za-z])SYD([^A-Za-z]|$)/i, /Australia/i, /Sydney/i],

    "印度": [/🇮🇳/, /印度/i, /(^|[^A-Za-z])IN([^A-Za-z]|$)/i, /India/i, /Mumbai/i],

    "俄罗斯": [/🇷🇺/, /俄罗斯/i, /(^|[^A-Za-z])RU([^A-Za-z]|$)/i, /Russia/i, /Moscow/i],

    "巴西": [/🇧🇷/, /巴西/i, /(^|[^A-Za-z])BR([^A-Za-z]|$)/i, /Brazil/i],

    "土耳其": [/🇹🇷/, /土耳其/i, /(^|[^A-Za-z])TR([^A-Za-z]|$)/i, /Turkey/i, /Istanbul/i],

    "阿联酋": [/🇦🇪/, /阿联酋/i, /迪拜/i, /(^|[^A-Za-z])AE([^A-Za-z]|$)/i, /Dubai/i],

    "南非": [/🇿🇦/, /南非/i, /(^|[^A-Za-z])ZA([^A-Za-z]|$)/i, /South\s*Africa/i],

    "西班牙": [/🇪🇸/, /西班牙/i, /(^|[^A-Za-z])ES([^A-Za-z]|$)/i, /Spain/i, /Madrid/i],

    "意大利": [/🇮🇹/, /意大利/i, /(^|[^A-Za-z])IT([^A-Za-z]|$)/i, /Italy/i, /Milan/i],

    "波兰": [/🇵🇱/, /波兰/i, /(^|[^A-Za-z])PL([^A-Za-z]|$)/i, /Poland/i, /Warsaw/i],

    // CH-01 仍命中瑞士：排除连字符会误伤 CH- 开头真实瑞士节点，权衡保留。
    "瑞士": [/🇨🇭/, /瑞士/i, /(^|[^A-Za-z])CH(?![0-9A-Za-z])/i, /Switzerland/i, /Zurich/i],

    "瑞典": [/🇸🇪/, /瑞典/i, /(^|[^A-Za-z])SE([^A-Za-z]|$)/i, /Sweden/i, /Stockholm/i],

    "芬兰": [/🇫🇮/, /芬兰/i, /(^|[^A-Za-z])FI([^A-Za-z]|$)/i, /Finland/i, /Helsinki/i]

  };

  function detectRegion(proxyName) {

    for (var region in regionPatterns) {

      if (!regionPatterns.hasOwnProperty(region)) {

        continue;

      }

      var patterns =
        regionPatterns[region];

      for (var i = 0; i < patterns.length; i++) {

        if (patterns[i].test(proxyName)) {

          return region;

        }

      }

    }

    return "其他地区";

  }

  // ================================================================
  // 22. Build region node lists
  // ================================================================

  var regionNodes = { "其他地区": [] };

  Object.keys(regionPatterns).forEach(function(region) {

    regionNodes[region] = [];

  });

  originalProxies.forEach(function(proxy) {

    if (!proxy || !proxy.name || isInfoNode(proxy.name)) {

      return;

    }

    var region =
      detectRegion(String(proxy.name));

    if (regionNodes[region].indexOf(proxy.name) < 0) {

      regionNodes[region].push(proxy.name);

    }

  });

  // ================================================================
  // 23. Region order
  // ================================================================

  var regionOrder = [

    "日本",

    "香港",

    "新加坡",

    "台湾",

    "韩国",

    "美国",

    "加拿大",

    "英国",

    "德国",

    "法国",

    "荷兰",

    "澳大利亚",

    "印度",

    "俄罗斯",

    "巴西",

    "土耳其",

    "阿联酋",

    "南非",

    "西班牙",

    "意大利",

    "波兰",

    "瑞士",

    "瑞典",

    "芬兰",

    "其他地区"

  ];

  // ================================================================
  // 24. Create region auto groups (smart / URL-Test)
  // ================================================================

  var regionGroups = [];

  regionOrder.forEach(function(region) {

    var nodes =
      regionNodes[region];

    if (

      !nodes ||

      nodes.length === 0

    ) {

      return;

    }

    var group = applyAutoSelection({

      "name": region,

      "proxies": nodes

    });

    var icon =
      getGroupIcon(region);

    if (icon) {

      group["icon"] = icon;

    }

    regionGroups.push(group);

  });

  var availableRegions =
    regionGroups.map(function(group) {

      return group.name;

    });

  // ================================================================
  // 24.5 运营商组（借鉴 DustinWin/BestCF 按 CMCC/CUCC/CTCC 分组、
  // Sub-Store 运营商正则 carriers 的做法：按节点名识别、无节点不建组。
  // 英文缩写加非字母边界防子串误判；与地区组不互斥，同一节点可同时
  // 进地区组与运营商组。纯 provider 订阅枚举不到节点，与地区组同限。
  // ================================================================

  var operatorPatterns = {

    "中国移动": [
      /中国移动|移動|移动/i,
      /China\s*Mobile/i,
      /(^|[^A-Za-z])CMCC([^A-Za-z]|$)/i,
      /(^|[^A-Za-z])CMI([^A-Za-z]|$)/i,
      /(^|[^A-Za-z])CM([^A-Za-z]|$)/i
    ],

    "中国联通": [
      /中国联通|聯通|联通/i,
      /China\s*Unicom/i,
      /Unicom/i,
      /(^|[^A-Za-z])CUCC([^A-Za-z]|$)/i,
      /(^|[^A-Za-z])CUG([^A-Za-z]|$)/i,
      /(^|[^A-Za-z])CU([^A-Za-z]|$)/i,
      /(^|[^0-9])(9929|4837)([^0-9]|$)/
    ],

    "中国电信": [
      /中国电信|電信|电信/i,
      /China\s*Telecom/i,
      /Telecom/i,
      /(^|[^A-Za-z])CTCC([^A-Za-z]|$)/i,
      /(^|[^A-Za-z])CN2([^A-Za-z]|$)/i,
      /(^|[^A-Za-z])CT([^A-Za-z]|$)/i
    ]

  };

  var operatorOrder = ["中国移动", "中国联通", "中国电信"];

  var operatorGroups = [];

  operatorOrder.forEach(function(operator) {

    var nodes = [];

    originalProxies.forEach(function(proxy) {

      if (!proxy || !proxy.name || isInfoNode(proxy.name)) return;

      var matched = operatorPatterns[operator].some(function(pattern) {
        return pattern.test(String(proxy.name));
      });

      if (matched && nodes.indexOf(proxy.name) < 0) nodes.push(proxy.name);

    });

    if (nodes.length === 0) return;

    var operatorGroup = applyAutoSelection({
      "name": operator,
      "proxies": nodes
    });

    var operatorIcon = getGroupIcon(operator);

    if (operatorIcon) operatorGroup["icon"] = operatorIcon;

    operatorGroups.push(operatorGroup);

  });

  var availableOperators =
    operatorGroups.map(function(group) {

      return group.name;

    });

  // ================================================================
  // 25. Domestic Direct
  // ================================================================

  var domesticDirectGroup = {

    "name": "国内直连",

    "type": "select",

    "proxies": [

      "DIRECT"

    ]

  };

  var domesticIcon =
    getGroupIcon("国内直连");

  if (domesticIcon) {

    domesticDirectGroup["icon"] =
      domesticIcon;

  }

  // ================================================================
  // 26. One-click Proxy
  // ================================================================

  var mainSelector = {

    "name": "一键代理",

    "type": "select",

    "proxies": []

  };

  var mainIcon =
    getGroupIcon("一键代理");

  if (mainIcon) {

    mainSelector["icon"] =
      mainIcon;

  }

  // ================================================================
  // 27. Service groups
  // ================================================================

  // 自动选择恒为脚本自建组：不复用机场 auto 组名/对象，订阅同名组
  // 已随完全覆盖删除；provider 节点经 use 引用。
  var autoGroupName = "自动选择";
  var autoGroup = { "name": autoGroupName, "proxies": proxyNames.slice() };
  if (hasProviders) autoGroup["use"] = proxyProviders.slice();
  applyAutoSelection(autoGroup, Array.isArray(autoGroup["use"]) && autoGroup["use"].length > 0);
  var autoGroupIcon = getGroupIcon(autoGroupName);
  if (autoGroupIcon) autoGroup["icon"] = autoGroupIcon;

  // 近区池：港台日新韩节点 + 无地区名的优选/运营商命名节点（入口在近区）。
  // 地区明确时以地区为准：运营商名只在「其他地区」里判，故「联通-美国」
  // 不进近区、「电信-香港」按香港进近区，多地区订阅不误判。

  var nearNodes = [];

  ["香港", "台湾", "日本", "新加坡", "韩国"].forEach(function (region) {
    (regionNodes[region] || []).forEach(function (node) {
      if (nearNodes.indexOf(node) < 0) nearNodes.push(node);
    });
  });

  (regionNodes["其他地区"] || []).forEach(function (node) {
    if ((/优选\s*IP/i.test(node) || /(电信|移动|联通|广电)/.test(node)) && nearNodes.indexOf(node) < 0) nearNodes.push(node);
  });

  var nearGroupName = nearNodes.length > 0 ? "近区自动" : autoGroupName;

  var nearGroup = null;

  if (nearNodes.length > 0) {
    nearGroup = applyAutoSelection({ "name": "近区自动", "proxies": nearNodes });
    var nearIcon = getGroupIcon("近区自动");
    if (nearIcon) nearGroup["icon"] = nearIcon;
  }

  // 所有业务组选项统一排序：近区自动、自动选择、其他地区、手动选择、
  // 运营商组（移动/联通/电信，无节点不出现）、命名地区、国内直连（去重）。
  function selectorFrontOptions() {
    return [nearGroupName, autoGroupName].filter(
      function (name, idx, arr) { return arr.indexOf(name) === idx; }
    );
  }

  function selectorOptions() {
    var otherRegion = availableRegions.indexOf("其他地区") >= 0 ? ["其他地区"] : [];
    var namedRegions = availableRegions.filter(function (name) { return name !== "其他地区"; });
    return selectorFrontOptions()
      .concat(otherRegion)
      .concat(["手动选择"])
      .concat(availableOperators)
      .concat(namedRegions)
      .concat(["国内直连"])
      .filter(function (name, idx, arr) { return arr.indexOf(name) === idx; });
  }

  var mediaGroup = {

    "name": "媒体",

    "type": "select",

    "proxies":
      selectorOptions()

  };

  var mediaIcon = getGroupIcon("媒体");

  if (mediaIcon) mediaGroup["icon"] = mediaIcon;

  // 一键代理（MATCH 兜底）同样默认近区池。
  mainSelector.proxies =
    selectorOptions();

  function createBusinessGroup(name) {

    var group = {

      "name": name,

      "type": "select",

      "proxies":
        selectorOptions()

    };

    var icon =
      getGroupIcon(name);

    if (icon) {

      group["icon"] = icon;

    }

    return group;

  }

  // 共用手动组：单节点固定出口（防自动切 IP 触发风控），近区节点排前。

  var manualGroup = {

    "name": "手动选择",

    "type": "select",

    "proxies":
      nearNodes.slice()
        .concat(proxyNames)
        .filter(function (name, idx, arr) { return arr.indexOf(name) === idx; })

  };

  if (hasProviders) manualGroup["use"] = proxyProviders.slice();

  var manualIcon = getGroupIcon("手动选择");

  if (manualIcon) manualGroup["icon"] = manualIcon;

  // Muse：与其它业务组统一排序，默认近区自动。
  function claudeGroupProxies() {
    return selectorOptions()
      .filter(function (name, idx, arr) { return arr.indexOf(name) === idx; });
  }

  var businessGroups = [

    { "name": "Muse", "type": "select", "icon": getGroupIcon("Muse"), "proxies": claudeGroupProxies() },

    createBusinessGroup("AI"),

    createBusinessGroup("YouTube"),

    mediaGroup,

    createBusinessGroup("Google"),

    createBusinessGroup("GitHub"),

    createBusinessGroup("Telegram"),

    createBusinessGroup("Netflix"),

    createBusinessGroup("Spotify"),

    createBusinessGroup("TikTok"),

    createBusinessGroup("Steam"),

    createBusinessGroup("Apple"),

    createBusinessGroup("Microsoft")

  ];

  // ================================================================
  // 28. Network Test
  //
  // 网络检测跟一键代理（MATCH 兜底组），测的才是实际出口。
  // ================================================================

  var networkTestGroup = {

    "name": "网络检测",

    "type": "select",

    "proxies": []

  };

  networkTestGroup["proxies"] = [

    "一键代理"

  ];

  var networkTestIcon =
    getGroupIcon("网络检测");

  if (networkTestIcon) {

    networkTestGroup["icon"] =
      networkTestIcon;

  }

  // ================================================================
  // 29. 组显示顺序（借鉴 AkiraNyx/clash-party-override 总入口置顶、
  // wchiway/mihomo-proxy 服务组与地区组分开）：入口>业务>运营商>地区>工具。
  // 完全覆盖订阅组：此处赋值即全部组，订阅原有组无一保留。
  // ================================================================

  // 空订阅提示组：无节点且无 provider 时置顶显示，防静默全直连
  // 用户无感知；只作提示（DIRECT），不参与规则目标。
  var emptyWarningGroup = (proxyNames.length === 0 && !hasProviders)
    ? [{ "name": "⚠️订阅为空", "type": "select", "icon": getGroupIcon("⚠️订阅为空"), "proxies": ["DIRECT"] }]
    : [];

  config["proxy-groups"] =

    emptyWarningGroup

      .concat([mainSelector, manualGroup])

      .concat(nearGroup ? [nearGroup] : [])

      .concat([autoGroup])

      .concat(businessGroups)

      .concat(operatorGroups)

      .concat(regionGroups)

      .concat([

        networkTestGroup,

        domesticDirectGroup

      ]);

  // ================================================================
  // 30. Routing rules（YouTube 必须在 Google 前；显式域名打底防
  // GEOSITE 数据未下到时静默落 MATCH，规则集作长尾）
  // ================================================================

  config["rules"] = [

    // --------------------------------------------------------------
    // Private / LAN
    // --------------------------------------------------------------

    "DOMAIN-SUFFIX,lan,DIRECT",

    "DOMAIN-SUFFIX,local,DIRECT",

    "DOMAIN,localhost,DIRECT",

    "IP-CIDR,127.0.0.0/8,DIRECT,no-resolve",

    "IP-CIDR,10.0.0.0/8,DIRECT,no-resolve",

    "IP-CIDR,172.16.0.0/12,DIRECT,no-resolve",

    "IP-CIDR,192.168.0.0/16,DIRECT,no-resolve",

    // 用户自定义（顶部配置区）：直连 / 媒体 / 广告拦截。
    // 广告 GEOSITE 拦不了 YouTube 贴片（与正片同 googlevideo 域名）。
    "__USER_RULES__",

    // 国内/私有先直连（保国内 QUIC），其后屏蔽国外 QUIC 强制回退 TCP，
    // 防节点不支持 UDP 时 QUIC 绕过代理或卡顿。
    "GEOSITE,private,国内直连",
    "GEOIP,private,国内直连,no-resolve",
    "GEOSITE,cn,国内直连",
    "GEOIP,cn,国内直连,no-resolve",
    "AND,((NETWORK,UDP),(DST-PORT,443)),REJECT",

    // --------------------------------------------------------------
    // Network Test
    // --------------------------------------------------------------

    "DOMAIN,ipinfo.io,网络检测",
    "DOMAIN,api.ipify.org,网络检测",
    "DOMAIN,api64.ipify.org,网络检测",
    "DOMAIN,ifconfig.me,网络检测",
    "DOMAIN,icanhazip.com,网络检测",
    "DOMAIN-SUFFIX,browserleaks.com,网络检测",

    // --------------------------------------------------------------
    // AI
    // --------------------------------------------------------------

    "DOMAIN-SUFFIX,muse.ai,Muse",

    "DOMAIN-SUFFIX,meta.ai,Muse",

    "DOMAIN,gemini.google.com,AI",

    "DOMAIN-SUFFIX,openai.com,AI",

    "DOMAIN-SUFFIX,chatgpt.com,AI",

    "DOMAIN-SUFFIX,anthropic.com,AI",

    "DOMAIN-SUFFIX,claude.ai,AI",

    "GEOSITE,category-ai-!cn,AI",

    // 固定出口域名（顶部配置区），精确 DOMAIN 须在 google.com 后缀前，
    // 放在 YouTube 段之前更保险（accounts/myaccount 不命中 AI/YouTube 规则）。
    "__USER_FIXED_EXIT__",

    // --------------------------------------------------------------
    // YouTube
    //
    // MUST be before Google.
    // --------------------------------------------------------------

    "DOMAIN-SUFFIX,youtube.com,YouTube",

    "DOMAIN-SUFFIX,googlevideo.com,YouTube",

    "DOMAIN-SUFFIX,ytimg.com,YouTube",

    "DOMAIN-SUFFIX,youtu.be,YouTube",

    "DOMAIN-SUFFIX,youtube-nocookie.com,YouTube",

    // ggpht 是 YouTube 头像/图片域名，走 YouTube 组保留（部分 Google 图片同域，可接受）。
    "DOMAIN-SUFFIX,ggpht.com,YouTube",

    "GEOSITE,youtube,YouTube",

    // --------------------------------------------------------------
    // Google
    // --------------------------------------------------------------

    "DOMAIN-SUFFIX,google.com,Google",

    "DOMAIN-SUFFIX,googleapis.com,Google",

    "DOMAIN-SUFFIX,gstatic.com,Google",

    "DOMAIN-SUFFIX,googleusercontent.com,Google",

    "GEOSITE,google,Google",

    // --------------------------------------------------------------
    // GitHub
    // --------------------------------------------------------------

    "DOMAIN-SUFFIX,github.com,GitHub",

    "DOMAIN-SUFFIX,githubusercontent.com,GitHub",

    "DOMAIN-SUFFIX,githubassets.com,GitHub",

    // --------------------------------------------------------------
    // Netflix
    // --------------------------------------------------------------

    "DOMAIN-SUFFIX,netflix.com,Netflix",

    "DOMAIN-SUFFIX,nflxvideo.net,Netflix",

    "DOMAIN-SUFFIX,nflximg.net,Netflix",

    "DOMAIN-SUFFIX,nflxext.com,Netflix",

    "GEOSITE,netflix,Netflix",

    // --------------------------------------------------------------
    // Spotify
    // --------------------------------------------------------------

    "DOMAIN-SUFFIX,spotify.com,Spotify",

    "DOMAIN-SUFFIX,scdn.co,Spotify",

    "DOMAIN-SUFFIX,spotifycdn.com,Spotify",

    "GEOSITE,spotify,Spotify",

    // --------------------------------------------------------------
    // Steam
    // --------------------------------------------------------------

    "DOMAIN-SUFFIX,steampowered.com,Steam",

    "DOMAIN-SUFFIX,steamcommunity.com,Steam",

    "DOMAIN-SUFFIX,steamstatic.com,Steam",

    "GEOSITE,steam,Steam",

    // --------------------------------------------------------------
    // Telegram
    // --------------------------------------------------------------

    "DOMAIN-SUFFIX,telegram.org,Telegram",

    "DOMAIN-SUFFIX,t.me,Telegram",

    "DOMAIN-SUFFIX,telegram.me,Telegram",

    "GEOSITE,telegram,Telegram",

    // --------------------------------------------------------------
    // TikTok
    // --------------------------------------------------------------

    "DOMAIN-SUFFIX,tiktok.com,TikTok",

    "DOMAIN-SUFFIX,tiktokcdn.com,TikTok",

    "DOMAIN-SUFFIX,tiktokv.com,TikTok",

    "GEOSITE,tiktok,TikTok",

    // --------------------------------------------------------------
    // Apple
    // --------------------------------------------------------------

    "DOMAIN-SUFFIX,apple.com,Apple",

    "DOMAIN-SUFFIX,icloud.com,Apple",

    "DOMAIN-SUFFIX,mzstatic.com,Apple",

    "GEOSITE,apple,Apple",

    // --------------------------------------------------------------
    // Microsoft
    // --------------------------------------------------------------

    "DOMAIN-SUFFIX,microsoft.com,Microsoft",

    "DOMAIN-SUFFIX,microsoftonline.com,Microsoft",

    "DOMAIN-SUFFIX,office.com,Microsoft",

    "DOMAIN-SUFFIX,live.com,Microsoft",

    "GEOSITE,microsoft,Microsoft",

    // --------------------------------------------------------------
    // Final
    // --------------------------------------------------------------

    "MATCH,一键代理"

  ];

  // 展开用户自定义规则（保持原顺序位置）
  var userRules = USER_DIRECT_DOMAINS.map(function (d) { return "DOMAIN-SUFFIX," + d + ",DIRECT"; })
    .concat(USER_MEDIA_DOMAINS.map(function (d) { return "DOMAIN-SUFFIX," + d + ",媒体"; }))
    .concat(USER_ENABLE_ADS_REJECT
      ? USER_ADS_SUFFIXES.map(function (d) { return "DOMAIN-SUFFIX," + d + ",REJECT"; })
          .concat(USER_ADS_DOMAINS.map(function (d) { return "DOMAIN," + d + ",REJECT"; }))
          .concat(["GEOSITE,category-ads-all,REJECT"])
      : []);
  var userFixedExit = USER_FIXED_EXIT_DOMAINS.map(function (d) { return "DOMAIN," + d + ",手动选择"; });
  config["rules"] = config["rules"].reduce(function (acc, rule) {
    if (rule === "__USER_RULES__") return acc.concat(userRules);
    if (rule === "__USER_FIXED_EXIT__") return acc.concat(userFixedExit);
    acc.push(rule);
    return acc;
  }, []);

  // 机场规则合并（开关默认关）：追加在脚本规则之后、MATCH 之前
  // （MATCH 之后不可达），脚本规则优先命中。机场自带 MATCH 先过滤，
  // 防与脚本 MATCH,一键代理 重复、使其后规则不可达。
  if (MERGE_AIRPORT_RULES && airportRules.length > 0) {
    var airportRulesNoMatch = airportRules.filter(function (r) {
      return !(typeof r === "string" && /^MATCH,/i.test(r));
    });
    var matchIdx = config["rules"].lastIndexOf("MATCH,一键代理");
    if (matchIdx >= 0) {
      config["rules"] = config["rules"].slice(0, matchIdx)
        .concat(airportRulesNoMatch, config["rules"].slice(matchIdx));
    } else {
      config["rules"] = config["rules"].concat(airportRulesNoMatch);
    }
  }

  // ================================================================
  // 30.5 清悬空引用：组选项/规则指向已不存在的组时剔除，迭代至稳定，
  // 防 mihomo 整份配置加载失败（MATCH 除外由规则过滤逻辑保留目标校验）。
  // ================================================================

  var droppedGroupCount = 0;
  var droppedRuleCount = 0;
  var changed = true;
  while (changed) {
    changed = false;
    var validNames = {};
    config["proxies"].forEach(function (pr) {
      if (pr && pr.name) validNames[pr.name] = true;
    });
    config["proxy-groups"].forEach(function (gr) {
      if (gr && gr.name) validNames[gr.name] = true;
    });
    Object.keys(builtinTargets).forEach(function (k) { validNames[k] = true; });

    // 完全覆盖后全部组均为自建组，proxies 只含本地节点/自建组名
    // （provider 节点经 use/filter 引用，不写进 proxies），可全组清理。
    config["proxy-groups"].forEach(function (gr) {
      if (!gr || !Array.isArray(gr.proxies)) return;
      var before = gr.proxies.length;
      gr.proxies = gr.proxies.filter(function (nm) { return validNames[nm]; });
      if (gr.proxies.length !== before) changed = true;
    });

    var keptGroups = config["proxy-groups"].filter(function (gr) {
      // 有 use / filter / exclude-filter 的组即使 proxies 为空也保留，
      // 节点靠 provider 运行时载入与过滤。
      return gr && (!Array.isArray(gr.proxies) || gr.proxies.length > 0 ||
        (Array.isArray(gr["use"]) && gr["use"].length > 0) ||
        gr["filter"] || gr["exclude-filter"]);
    });
    if (keptGroups.length !== config["proxy-groups"].length) {
      droppedGroupCount += config["proxy-groups"].length - keptGroups.length;
      config["proxy-groups"] = keptGroups;
      changed = true;
    }
  }

  if (Array.isArray(config["rules"])) {
    var validGroupNames = {};
    config["proxy-groups"].forEach(function (gr) {
      if (gr && gr.name) validGroupNames[gr.name] = true;
    });
    Object.keys(builtinTargets).forEach(function (k) { validGroupNames[k] = true; });
    config["proxies"].forEach(function (pr) {
      if (pr && pr.name) validGroupNames[pr.name] = true;
    });
    var rulesBefore = config["rules"].length;
    config["rules"] = config["rules"].filter(function (rule) {
      if (typeof rule !== "string") return true;
      // 逻辑规则目标不在 parts[2]，跳过过滤防误删（不解析完整语法）。
      if (/^(AND|OR|NOT),/i.test(rule)) return true;
      var parts = rule.split(",");
      // Target is parts[1] for MATCH, parts[2] for all other rule
      // types (IP-CIDR / GEOIP rules carry a trailing ",no-resolve",
      // so the last element is NOT the target).
      // 注意：AND/OR/NOT 逻辑规则目标不在 parts[2]，本脚本无此类规则；
      // 扩展逻辑规则时需在此单独解析。
      var target = parts[0] === "MATCH" ? parts[1] : parts[2];
      if (!target) return true;
      return !!validGroupNames[target];
    });
    droppedRuleCount = rulesBefore - config["rules"].length;
  }

  // ================================================================
  // 31. 校验 + 摘要日志（只警告不改配置，排障友好）
  // ================================================================

  (function validateConfig() {
    if (typeof console === "undefined" || !console.log) return;
    var warnings = [];
    var proxySeen = {}, groupSeen = {};
    (config["proxies"] || []).forEach(function (pr) {
      if (!pr || !pr.name) return;
      if (proxySeen[pr.name]) warnings.push("重名 proxy: " + pr.name);
      proxySeen[pr.name] = true;
    });
    (config["proxy-groups"] || []).forEach(function (gr) {
      if (!gr || !gr.name) return;
      if (groupSeen[gr.name]) warnings.push("重名 group: " + gr.name);
      if (proxySeen[gr.name]) warnings.push("proxy 与 group 同名: " + gr.name);
      groupSeen[gr.name] = true;
      var empty = (!Array.isArray(gr.proxies) || gr.proxies.length === 0) &&
        !(Array.isArray(gr["use"]) && gr["use"].length > 0) &&
        !gr["filter"] && !gr["exclude-filter"];
      if (empty) warnings.push("空组: " + gr.name);
      (Array.isArray(gr["use"]) ? gr["use"] : []).forEach(function (u) {
        if (!config["proxy-providers"] || !config["proxy-providers"][u]) {
          warnings.push("组 " + gr.name + " 的 use 指向不存在的 provider: " + u);
        }
      });
    });
    (config["rules"] || []).forEach(function (rule) {
      if (typeof rule !== "string" || /^(AND|OR|NOT),/i.test(rule)) return;
      var parts = rule.split(",");
      var target = parts[0] === "MATCH" ? parts[1] : parts[2];
      if (target && !groupSeen[target] && !builtinTargets[target]) {
        warnings.push("规则目标不存在: " + rule);
      }
    });
    warnings.forEach(function (w) { console.log("[Clash_mi] 校验警告: " + w); });
    console.log("[Clash_mi] v" + SCRIPT_VERSION + " " + JSON.stringify({
      proxies: (config["proxies"] || []).length,
      groups: (config["proxy-groups"] || []).length,
      rules: (config["rules"] || []).length,
      providers: proxyProviders.length,
      droppedGroups: droppedGroupCount,
      droppedRules: droppedRuleCount,
      warnings: warnings.length
    }));
  })();

  return config;

}
