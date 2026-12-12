// 基于上游脚本：https://raw.githubusercontent.com/venera-app/venera-configs/a04e05591f7832f7166d6660546613c114d6738a/copy_manga.js
class CopyManga extends ComicSource {

  name = "拷贝漫画";

  key = "copy_manga";

  version = "1.5.0";

  minAppVersion = "1.6.0";

  url = "https://raw.githubusercontent.com/JunQianNuo/venera-sources/main/dist/copy_manga.js";

    async getReqID() {
        if (this.copyRegion === "0") {
            return "";
        }
        const reqIdUrl = "https://marketing.aiacgn.com/api/v2/adopr/query3/?format=json&ident=200100001";
        let reqId = "";
        try {
            const response = await this.networkGet(reqIdUrl, this.headers);

            if (response.status === 200) {
                const data = JSON.parse(response.body);
                reqId = data.results.request_id;
            }
        } catch (e) {
        }
        return reqId;
    }

    get headers() {
        let token = this.loadData("token");
        let secret = "M2FmMDg1OTAzMTEwMzJlZmUwNjYwNTUwYTA1NjNhNTM="

        let now = new Date(Date.now());
        let year = now.getFullYear();
        let month = (now.getMonth() + 1).toString().padStart(2, '0');
        let day = now.getDate().toString().padStart(2, '0');
        let ts = Math.floor(now.getTime() / 1000).toString()

        if (!token) {
            token = "";
        } else {
            token = " " + token;
        }

        let sig = Convert.hmacString(
            Convert.decodeBase64(secret),
            Convert.encodeUtf8(ts),
            "sha256"
        )

        return {
            "User-Agent": `COPY/3.0.6`,
            "source": "copyApp",
            "deviceinfo": this.deviceinfo,
            "dt": `${year}.${month}.${day}`,
            "platform": "3",
            "referer": `com.copymanga.app-3.0.6`,
            "version": "3.0.6",
            "device": this.device,
            "pseudoid": this.pseudoid,
            "Accept": "application/json",
            "region": this.copyRegion,
            "authorization": `Token${token}`,
            "umstring": "b4c89ca4104ea9a97750314d791520ac",
            "x-auth-timestamp": ts,
            "x-auth-signature": sig,
        }
    }

    // static defaultCopyVersion = "3.0.6"

    // static defaultCopyPlatform = "2"

    static defaultCopyRegion = "0"

    static defaultImageQuality = "1500"

    static defaultApiUrl = 'api.copy2000.online'

    static searchApi = "/api/kb/web/searchb/comics"

    get deviceinfo() {
        let info = this.loadData("_deviceinfo");
        if (!info) {
            info = CopyManga.generateDeviceInfo();
            this.saveData("_deviceinfo", info);
        }
        return info;
    }

    get device() {
        let dev = this.loadData("_device");
        if (!dev) {
            dev = CopyManga.generateDevice();
            this.saveData("_device", dev);
        }
        return dev;
    }

    get pseudoid() {
        let pid = this.loadData("_pseudoid");
        if (!pid) {
            pid = CopyManga.generatePseudoid();
            this.saveData("_pseudoid", pid);
        }
        return pid;
    }

    // get copyVersion() {
    //     return this.loadSetting('version')
    // }

    // get copyPlatform()
    // return this.loadSetting('platform')
    // }

    static generateDeviceInfo() {
        return `${randomInt(1000000, 9999999)}V-${randomInt(1000, 9999)}`;
    }

    static generateDevice() {
        function randCharA() {
            return String.fromCharCode(65 + randomInt(0, 25));
        }
        function randDigit() {
            return String.fromCharCode(48 + randomInt(0, 9));
        }
        return (
            randCharA() +
            randCharA() +
            randDigit() +
            randCharA() + "." +
            randDigit() +
            randDigit() +
            randDigit() +
            randDigit() +
            randDigit() +
            randDigit() + "." +
            randDigit() +
            randDigit() +
            randDigit()
        );
    }

    static generatePseudoid() {
        const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
        let pseudoid = '';
        for (let i = 0; i < 16; i++) {
            pseudoid += chars.charAt(randomInt(0, chars.length - 1));
        }
        return pseudoid;
    }

    // 清除已保存的设备信息, 下次构造请求头时会重新生成
    clearDeviceInfo() {
        this.deleteData("_deviceinfo");
        this.deleteData("_device");
        this.deleteData("_pseudoid");
    }

    // 每次网络请求结束后调用; 若开启了对应设置则自动清除设备信息
    afterRequest() {
        if (this.loadSetting('auto_clear_device_info') === true) {
            this.clearDeviceInfo();
        }
    }

    async networkGet(url, headers) {
        try {
            return await Network.get(url, headers);
        } finally {
            this.afterRequest();
        }
    }

    async networkPost(url, headers, data) {
        try {
            return await Network.post(url, headers, data);
        } finally {
            this.afterRequest();
        }
    }

    get apiUrl() {
        return `https://${this.loadSetting('base_url')}`
    }

    get copyRegion() {
        return this.loadSetting('region') || this.defaultCopyRegion
    }

    get imageQuality() {
        return this.loadSetting('image_quality') || this.defaultImageQuality
    }

    init() {
        // 用于储存 { 作者名 : 英文参数 }
        this.author_path_word_dict = {}
        this.refreshSearchApi()
        this.refreshAppApi()
    }

    /// account
    /// set this to null to desable account feature
    account = {
        /// login func
        login: async (account, pwd) => {
            let salt = randomInt(1000, 9999)
            let base64 = Convert.encodeBase64(Convert.encodeUtf8(`${pwd}-${salt}`))
            let res = await this.networkPost(
                `${this.apiUrl}/api/v3/login`,
                {
                    ...this.headers,
                    "Content-Type": "application/x-www-form-urlencoded;charset=utf-8"
                },
                `username=${account}&password=${base64}\n&salt=${salt}&authorization=Token+`
            );
            if (res.status === 200) {
                let data = JSON.parse(res.body)
                let token = data.results.token
                this.saveData('token', token)
                return "ok"
            } else {
                throw `Invalid Status Code ${res.status}`
            }
        },
        // callback when user log out
        logout: () => {
            this.deleteData('token')
        },
        registerWebsite: null
    }

    /// explore pages
    explore = [
        {
            title: "拷贝漫画",
            type: "singlePageWithMultiPart",
            load: async () => {
                let dataStr = await this.networkGet(
                    `${this.apiUrl}/api/v3/h5/homeIndex`,
                    this.headers
                )

                if (dataStr.status !== 200) {
                    throw `Invalid status code: ${dataStr.status}`
                }

                let data = JSON.parse(dataStr.body)

                function parseComic(comic) {
                    if (comic["comic"] !== null && comic["comic"] !== undefined) {
                        comic = comic["comic"]
                    }
                    let tags = []
                    if (comic["theme"] !== null && comic["theme"] !== undefined) {
                        tags = comic["theme"].map(t => t["name"])
                    }
                    let author = null

                    if (Array.isArray(comic["author"]) && comic["author"].length > 0) {
                        author = comic["author"][0]["name"]
                    }

                    return {
                        id: comic["path_word"],
                        title: comic["name"],
                        subTitle: author,
                        cover: comic["cover"],
                        tags: tags
                    }
                }

                let res = {}
                res["推荐"] = data["results"]["recComics"]["list"].map(parseComic)
                res["热门"] = data["results"]["hotComics"].map(parseComic)
                res["最新"] = data["results"]["newComics"].map(parseComic)
                res["完结"] = data["results"]["finishComics"]["list"].map(parseComic)
                res["今日排行"] = data["results"]["rankDayComics"]["list"].map(parseComic)
                res["本周排行"] = data["results"]["rankWeekComics"]["list"].map(parseComic)
                res["本月排行"] = data["results"]["rankMonthComics"]["list"].map(parseComic)

                return res
            }
        }
    ]

    static category_param_dict = {
        "全部": "",
        "愛情": "aiqing",
        "歡樂向": "huanlexiang",
        "冒險": "maoxian",
        "奇幻": "qihuan",
        "百合": "baihe",
        "校园": "xiaoyuan",
        "科幻": "kehuan",
        "東方": "dongfang",
        "耽美": "danmei",
        "生活": "shenghuo",
        "格鬥": "gedou",
        "轻小说": "qingxiaoshuo",
        "悬疑": "xuanyi",
        "其他": "qita",
        "神鬼": "shengui",
        "职场": "zhichang",
        "TL": "teenslove",
        "萌系": "mengxi",
        "治愈": "zhiyu",
        "長條": "changtiao",
        "四格": "sige",
        "节操": "jiecao",
        "舰娘": "jianniang",
        "竞技": "jingji",
        "搞笑": "gaoxiao",
        "伪娘": "weiniang",
        "热血": "rexue",
        "励志": "lizhi",
        "性转换": "xingzhuanhuan",
        "彩色": "COLOR",
        "後宮": "hougong",
        "美食": "meishi",
        "侦探": "zhentan",
        "AA": "aa",
        "音乐舞蹈": "yinyuewudao",
        "魔幻": "mohuan",
        "战争": "zhanzheng",
        "历史": "lishi",
        "异世界": "yishijie",
        "惊悚": "jingsong",
        "机战": "jizhan",
        "都市": "dushi",
        "穿越": "chuanyue",
        "恐怖": "kongbu",
        "C100": "comiket100",
        "重生": "chongsheng",
        "C99": "comiket99",
        "C101": "comiket101",
        "C97": "comiket97",
        "C96": "comiket96",
        "生存": "shengcun",
        "宅系": "zhaixi",
        "武侠": "wuxia",
        "C98": "C98",
        "C95": "comiket95",
        "FATE": "fate",
        "转生": "zhuansheng",
        "無修正": "Uncensored",
        "仙侠": "xianxia",
        "LoveLive": "loveLive"
    }

    category = {
        title: "拷贝漫画",
        parts: [
            {
                name: "拷贝漫画",
                type: "fixed",
                categories: ["排行"],
                categoryParams: ["ranking"],
                itemType: "category"
            },
            {
                name: "主题",
                type: "fixed",
                categories: Object.keys(CopyManga.category_param_dict),
                categoryParams: Object.values(CopyManga.category_param_dict),
                itemType: "category"
            }
        ]
    }

    categoryComics = {
        load: async (category, param, options, page) => {
            let category_url;
            // 分类-排行
            if (category === "排行" || param === "ranking") {
                category_url = `${this.apiUrl}/api/v3/ranks?limit=30&offset=${(page - 1) * 30}&_update=true&type=1&audience_type=${options[0]}&date_type=${options[1]}`
            } else {
                // 分类-主题
                if (category !== undefined && category !== null) {
                    // 若传入category，则转化为对应param
                    param = CopyManga.category_param_dict[category] || "";
                }
                options = options.map(e => e.replace("*", "-"))
                category_url = `${this.apiUrl}/api/v3/comics?limit=30&offset=${(page - 1) * 30}&ordering=${options[1]}&theme=${param}&top=${options[0]}`
            }


            let res = await this.networkGet(
                category_url,
                this.headers
            )
            if (res.status !== 200) {
                throw `Invalid status code: ${res.status}`
            }

            let data = JSON.parse(res.body)

            function parseComic(comic) {
                //判断是否是漫画排名格式
                let sort = null
                let popular = 0
                let rise_sort = 0;
                if (comic["sort"] !== null && comic["sort"] !== undefined) {
                    sort = comic["sort"]
                    rise_sort = comic["rise_sort"]
                    popular = comic["popular"]
                }

                if (comic["comic"] !== null && comic["comic"] !== undefined) {
                    comic = comic["comic"]
                }
                let tags = []
                if (comic["theme"] !== null && comic["theme"] !== undefined) {
                    tags = comic["theme"].map(t => t["name"])
                }
                let author = null
                let author_num = 0
                if (Array.isArray(comic["author"]) && comic["author"].length > 0) {
                    author = comic["author"][0]["name"]
                    author_num = comic["author"].length
                }

                //如果是漫画排名，则描述为 排名(+升降箭头)+作者+人气
                if (sort !== null) {
                    return {
                        id: comic["path_word"],
                        title: comic["name"],
                        subTitle: author,
                        cover: comic["cover"],
                        tags: tags,
                        description: `${sort} ${rise_sort > 0 ? '▲' : rise_sort < 0 ? '▽' : '-'}\n` +
                            `${author_num > 1 ? `${author} 等${author_num}位` : author}\n` +
                            `🔥${(popular / 10000).toFixed(1)}W`
                    }
                    //正常情况的描述为更新时间
                } else {
                    return {
                        id: comic["path_word"],
                        title: comic["name"],
                        subTitle: author,
                        cover: comic["cover"],
                        tags: tags,
                        description: comic["datetime_updated"]
                    }
                }
            }

            return {
                comics: data["results"]["list"].map(parseComic),
                maxPage: (data["results"]["total"] - (data["results"]["total"] % 21)) / 21 + 1
            }
        },
        optionList: [
            {
                options: [
                    "-全部",
                    "japan-日漫",
                    "korea-韩漫",
                    "west-美漫",
                    "finish-已完结"
                ],
                notShowWhen: null,
                showWhen: Object.keys(CopyManga.category_param_dict)
            },
            {
                options: [
                    "*datetime_updated-时间倒序",
                    "datetime_updated-时间正序",
                    "*popular-热度倒序",
                    "popular-热度正序",
                ],
                notShowWhen: null,
                showWhen: Object.keys(CopyManga.category_param_dict)
            },
            {
                options: [
                    "male-男频",
                    "female-女频"
                ],
                notShowWhen: null,
                showWhen: ["排行"]
            },
            {
                options: [
                    "day-上升最快",
                    "week-最近7天",
                    "month-最近30天",
                    "total-總榜單"
                ],
                notShowWhen: null,
                showWhen: ["排行"]
            }
        ]
    }

    search = {
        load: async (keyword, options, page) => {
            let author;
            if (keyword.startsWith("作者:")) {
                author = keyword.substring("作者:".length).trim();
            }
            let res;
            // 通过onClickTag传入时有"作者:"前缀，处理这种情况
            if (author && author in this.author_path_word_dict) {
                let path_word = encodeURIComponent(this.author_path_word_dict[author]);
                res = await this.networkGet(
                    `${this.apiUrl}/api/v3/comics?limit=30&offset=${(page - 1) * 30}&ordering=-datetime_updated&author=${path_word}`,
                    this.headers
                )
            }
            // 一般的搜索情况
            else {
                let q_type = "";
                if (options && options[0]) {
                    q_type = options[0];
                }
                keyword = encodeURIComponent(keyword)
                let search_url = this.loadSetting('search_api') === "webAPI"
                    ? `${this.apiUrl}${CopyManga.searchApi}`
                    : `${this.apiUrl}/api/v3/search/comic`
                res = await this.networkGet(
                    `${search_url}?limit=30&offset=${(page - 1) * 30}&q=${keyword}&q_type=${q_type}`,
                    this.headers
                )
            }
            if (res.status !== 200) {
                throw `Invalid status code: ${res.status}`
            }

            let data = JSON.parse(res.body)

            function parseComic(comic) {
                if (comic["comic"] !== null && comic["comic"] !== undefined) {
                    comic = comic["comic"]
                }
                let tags = []
                if (comic["theme"] !== null && comic["theme"] !== undefined) {
                    tags = comic["theme"].map(t => t["name"])
                }
                let author = null

                if (Array.isArray(comic["author"]) && comic["author"].length > 0) {
                    author = comic["author"][0]["name"]
                }

                return {
                    id: comic["path_word"],
                    title: comic["name"],
                    subTitle: author,
                    cover: comic["cover"],
                    tags: tags,
                    description: comic["datetime_updated"]
                }
            }

            return {
                comics: data["results"]["list"].map(parseComic),
                maxPage: (data["results"]["total"] - (data["results"]["total"] % 21)) / 21 + 1
            }
        },
        optionList: [
            {
                type: "select",
                options: [
                    "-全部",
                    "name-名称",
                    "author-作者",
                    "local-汉化组"
                ],
                label: "搜索选项"
            }
        ]
    }

    favorites = {
        multiFolder: false,
        addOrDelFavorite: async (comicId, folderId, isAdding) => {
            let is_collect = isAdding ? 1 : 0
            let token = this.loadData("token");
            let comic_id;
            if (this.useWebReader) {
                comic_id = (await this.webDetail(comicId)).subId;
                if (!comic_id) throw new Error('网页缺少漫画编号，未修改网络收藏');
            } else {
                const reqId = await this.getReqID();
                const comicData = await this.networkGet(
                    `${this.apiUrl}/api/v3/comic2/${comicId}?in_mainland=true&request_id=${reqId}&platform=3`,
                    this.headers
                );
                comic_id = this.readResponse('详情', comicData).comic.uuid;
            }
            let res = await this.networkPost(
                `${this.apiUrl}/api/v3/member/collect/comic`,
                {
                    ...this.headers,
                    "Content-Type": "application/x-www-form-urlencoded;charset=utf-8",
                },
                `comic_id=${comic_id}&is_collect=${is_collect}&authorization=Token+${token}`
            )
            if (res.status === 401) {
                throw `Login expired`;
            }
            if (res.status !== 200) {
                throw `Invalid status code: ${res.status}`
            }
            return "ok"
        },
        loadComics: async (page, folder) => {
            let ordering = this.loadSetting('favorites_ordering') || '-datetime_updated';
            var res = await this.networkGet(
                `${this.apiUrl}/api/v3/member/collect/comics?limit=30&offset=${(page - 1) * 30}&free_type=1&ordering=${ordering}`,
                this.headers
            )

            if (res.status === 401) {
                throw `Login expired`
            }

            if (res.status !== 200) {
                throw `Invalid status code: ${res.status}`
            }

            let data = JSON.parse(res.body)

            function parseComic(comic) {
                if (comic["comic"] !== null && comic["comic"] !== undefined) {
                    comic = comic["comic"]
                }
                let tags = []
                if (comic["theme"] !== null && comic["theme"] !== undefined) {
                    tags = comic["theme"].map(t => t["name"])
                }
                let author = null

                if (Array.isArray(comic["author"]) && comic["author"].length > 0) {
                    author = comic["author"][0]["name"]
                }

                return {
                    id: comic["path_word"],
                    title: comic["name"],
                    subTitle: author,
                    cover: comic["cover"],
                    tags: tags,
                    description: comic["datetime_updated"]
                }
            }

            return {
                comics: data["results"]["list"].map(parseComic),
                maxPage: (data["results"]["total"] - (data["results"]["total"] % 21)) / 21 + 1
            }
        }
    }

    // 诊断只输出固定词条和明确的等待时长。服务端可能在提示里回显账号或请求数据。
    readingError(stage, res, data, fallback) {
        const text = [data?.message, data?.msg, data?.detail, data?.results?.detail, data?.results?.message]
            .filter(value => typeof value === 'string').join(' ')
            .replace(/https?:\/\/\S+/gi, ' ');
        const wait = text.match(/(?:expected available in|retry after|wait|等待|稍[候等]|请等|請等)\s*(\d{1,6})\s*(seconds?|minutes?|hours?|秒|分[钟鐘]|小[时時])/i);
        let reason = fallback || '未识别服务端提示';
        if (/更新.{0,12}(?:app|版本|客[户戶]端)|正版|破解|upgrade.{0,12}app/i.test(text)) {
            reason = '提示更新客户端或使用正版';
        } else if (res.status === 429 || /(?:throttl|too many requests|expected available in|频繁|頻繁|频率|頻率)/i.test(text)) {
            reason = '提示请求频率受限';
        } else if (/登[录錄入]|log[ -]?in|sign[ -]?in/i.test(text) || res.status === 401) {
            reason = '登录状态或验证提示';
        } else if (/\bip\b/i.test(text)) {
            reason = '提示涉及 IP';
        } else if (/[设設][备備]|裝置|装置|device/i.test(text)) {
            reason = '提示涉及设备';
        } else if (/[账帳帐][号號戶户]|account/i.test(text)) {
            reason = '提示涉及账号';
        } else if (/限制|禁止|拒[绝絕]|blocked|forbidden/i.test(text) || res.status === 403) {
            reason = '访问受限，具体原因未明';
        }
        if (wait) {
            const unit = /^(h|小)/i.test(wait[2]) ? '小时' : /^(m|分)/i.test(wait[2]) ? '分钟' : '秒';
            reason += '，建议等待' + wait[1] + unit;
        }
        const code = String(data?.code ?? '');
        const business = /^\d{3}$/.test(code) && code !== String(res.status) ? '，业务码 ' + code : '';
        const line = '[拷贝诊断 ' + this.version + '] ' + stage + ' HTTP ' + res.status + business + '，' + reason;
        console.log(line);
        throw new Error(line);
    }

    readResponse(stage, res) {
        let data;
        try {
            data = JSON.parse(res.body);
        } catch (_) {
            this.readingError(stage, res, null, '非 JSON 响应');
        }
        if (res.status !== 200 || String(data?.code) === '210' || !data?.results) {
            this.readingError(stage, res, data);
        }
        return data.results;
    }

    get useWebReader() {
        return this.loadSetting('reading_mode') !== 'app';
    }

    static webRoot = 'https://www.copy4000.com';

    async webGet(path, stage, referer) {
        // 网页只读取公开页面，不向它发送客户端账号或设备请求头。
        const res = await Network.get(CopyManga.webRoot + path, {
            Referer: referer || CopyManga.webRoot + '/',
            'User-Agent': 'Mozilla/5.0'
        });
        if (res.status !== 200) this.readingError(stage, res);
        return res;
    }

    // 只读取页面声明的字符串，绝不执行网页脚本。
    webField(html, name) {
        const match = html.match(new RegExp("\\b(?:var|let|const)\\s+" + name + "\\s*=\\s*['\"]([^'\"]+)['\"]"));
        return match?.[1];
    }

    webData(stage, res, key, payload) {
        if (!key || !payload) {
            let message = '未找到公开阅读数据，请检查网页或阅读权限';
            if (/請先登[錄入]|请先登[录入]|請登錄|请登录/.test(res.body)) {
                message = '请在网站确认登录和阅读权限';
            } else if (/\bcontentKey\s*=\s*['"]{2}/.test(res.body)) {
                message = '网站返回空页面，请稍后再试或手动切换阅读方式';
            }
            this.readingError(stage, res, null, message);
        }
        try {
            // 网页目录和图片清单采用相同的数据格式，前 16 个字符是 IV。
            const hex = payload.slice(16);
            if (key.length !== 16 || !/^[a-f0-9]+$/i.test(hex) || hex.length % 32) throw new Error();
            const bytes = new Uint8Array(hex.length / 2);
            for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
            const raw = new Uint8Array(Convert.decryptAesCbc(bytes.buffer, Convert.encodeUtf8(key),
                Convert.encodeUtf8(payload.slice(0, 16))));
            const pad = raw[raw.length - 1];
            if (pad < 1 || pad > 16 || raw.slice(-pad).some(n => n !== pad)) throw new Error();
            return JSON.parse(Convert.decodeUtf8(raw.slice(0, raw.length - pad).buffer));
        } catch (_) {
            this.readingError(stage, res, null, '网页数据格式已改变或不完整');
        }
    }

    async webDetail(id) {
        const path = '/comic/' + encodeURIComponent(id);
        const res = await this.webGet(path, '网页详情');
        const doc = new HtmlDocument(res.body);
        try {
            const text = selector => doc.querySelector(selector)?.text?.trim() || '';
            const title = text('.comicParticulars-title-right h6');
            const img = doc.querySelector('.comicParticulars-left-img img')?.attributes;
            const cover = img?.['data-src'] || img?.src;
            if (!title || !cover) this.readingError('网页详情', res, null, '未找到标题或封面，请检查网页或阅读权限');
            const collect = doc.querySelector('.collect')?.attributes?.onclick || '';
            const subId = collect.match(/collect\(['"]([a-f0-9-]{36})['"]\)/i)?.[1];
            const authors = doc.querySelectorAll('a[href^="/author/"]').map(a => {
                const name = a.text.trim();
                const slug = a.attributes.href.split('/')[2];
                if (slug) this.author_path_word_dict[name] = slug;
                return name;
            });
            const tags = doc.querySelectorAll('a[href^="/comics?theme="]').map(a => a.text.trim().replace(/^#/, ''));
            const fields = doc.querySelectorAll('span.comicParticulars-right-txt').map(e => e.text.trim());
            const updated = fields.filter(s => /^\d{4}-\d\d-\d\d/.test(s));
            const status = fields.filter(s => /連載|连载|完結|完结|停更/.test(s));
            return {
                url: CopyManga.webRoot + path, title, cover, subId, description: text('.intro'),
                tags: { '作者': authors, '更新': updated, '标签': tags, '状态': status },
                pageKey: this.webField(res.body, 'ccz')
            };
        } finally {
            doc.dispose();
        }
    }

    async webInfo(id) {
        const { pageKey, ...info } = await this.webDetail(id);
        const res = await this.webGet('/comicdetail/' + encodeURIComponent(id) + '/chapters', '网页目录', info.url);
        const payload = this.readResponse('网页目录', res);
        const data = this.webData('网页目录', res, pageKey, payload);
        let chapters = new Map();
        for (const group of Object.values(data?.groups || {})) {
            if (!Array.isArray(group?.chapters)) continue;
            const episodes = new Map();
            for (const item of group.chapters) {
                if (item?.id && item.name) episodes.set(String(item.id), item.name);
            }
            if (episodes.size) chapters.set(group.name || group.path_word || '目录', episodes);
        }
        // 只保存近期的目录编号和标题，不保存页面、图片地址或登录信息。
        const cacheKey = 'web_catalogs_v1';
        let recent = [];
        try {
            const saved = JSON.parse(this.loadData(cacheKey) || '[]');
            if (Array.isArray(saved)) recent = saved;
        } catch (_) {}
        if (chapters.size) {
            const entries = Array.from(chapters, ([name, eps]) => [name, Array.from(eps)]);
            const next = [[id, entries], ...recent.filter(row => row[0] !== id)].slice(0, 5);
            const value = JSON.stringify(next);
            if (value !== this.loadData(cacheKey)) this.saveData(cacheKey, value);
        } else {
            const cached = recent.find(row => row[0] === id);
            if (!cached) this.readingError('网页目录', res, null, '网站返回空目录，请稍后再试或手动切换阅读方式');
            chapters = new Map(cached[1].map(([name, eps]) => [name, new Map(eps)]));
            console.log('[拷贝诊断 ' + this.version + '] 网站返回空目录，显示上次保存的目录');
            info.description = '网站暂时返回空目录，当前显示上次保存的目录。\n' + info.description;
        }
        info.chapters = chapters;
        if (this.loadData('token')) {
            try {
                const query = await this.networkGet(this.apiUrl + '/api/v3/comic2/' + encodeURIComponent(id) + '/query', this.headers);
                info.isFavorite = this.readResponse('收藏状态', query).collect != null;
            } catch (_) {
                // 网站书架暂时不可用时保留未知状态，仍可阅读。
                console.log('[拷贝诊断 ' + this.version + '] 暂时无法确认网络收藏状态');
            }
        }
        return info;
    }

    async webEpisode(id, epId) {
        const path = '/comic/' + encodeURIComponent(id);
        const res = await this.webGet(path + '/chapter/' + encodeURIComponent(epId), '网页章节', CopyManga.webRoot + path);
        const pages = this.webData('网页章节', res, this.webField(res.body, 'cct'), this.webField(res.body, 'contentKey'));
        if (!Array.isArray(pages) || !pages.length || pages.some(p => typeof p?.url !== 'string' || !/^https:\/\/[^\s/]+\//i.test(p.url))) {
            this.readingError('网页章节', res, null, '图片列表缺失或地址异常');
        }
        return { images: pages.map(p => p.url) };
    }

    comic = {
        onImageLoad: () => this.useWebReader
            ? { headers: { Referer: CopyManga.webRoot + '/', 'User-Agent': 'Mozilla/5.0' } }
            : {},
        loadInfo: async (id) => {
            if (this.useWebReader) return this.webInfo(id);
            let getChapters = async (id, groups) => {
                let fetchSingle = async (id, path) => {
                    let reqId = await this.getReqID();
                    let res = await this.networkGet(
                        `${this.apiUrl}/api/v3/comic/${id}/group/${path}/chapters?limit=100&offset=0&in_mainland=true&request_id=${reqId}`,
                        this.headers
                    );
                    let data = this.readResponse('目录', res);
                    let eps = new Map();
                    data.list.forEach((e) => {
                        let title = e.name;
                        let id = e.uuid;
                        eps.set(id, title);
                    });
                    let maxChapter = data.total;
                    if (maxChapter > 100) {
                        let offset = 100;
                        while (offset < maxChapter) {
                            res = await this.networkGet(
                                `${this.apiUrl}/api/v3/comic/${id}/group/${path}/chapters?limit=100&offset=${offset}`,
                                this.headers
                            );
                            data = this.readResponse('目录', res);
                            data.list.forEach((e) => {
                                let title = e.name;
                                let id = e.uuid;
                                eps.set(id, title)
                            });
                            offset += 100;
                        }
                    }
                    return eps;
                };
                let keys = Object.keys(groups);
                let result = {};
                let futures = [];
                for (let group of keys) {
                    let path = groups[group]["path_word"];
                    futures.push((async () => {
                        result[group] = await fetchSingle(id, path);
                    })());
                }
                await Promise.all(futures);
                if (this.isAppVersionAfter("1.3.0")) {
                    // 支持多分组
                    let sortedResult = new Map();
                    for (let key of keys) {
                        let name = groups[key]["name"];
                        sortedResult.set(name, result[key]);
                    }
                    return sortedResult;
                } else {
                    // 合并所有分组
                    let merged = new Map();
                    for (let key of keys) {
                        for (let [k, v] of result[key]) {
                            merged.set(k, v);
                        }
                    }
                    return merged;
                }
            }

            let getFavoriteStatus = async (id) => {
                let res = await this.networkGet(`${this.apiUrl}/api/v3/comic2/${id}/query`, this.headers);
                return this.readResponse('收藏状态', res).collect != null;
            }
            let reqId = await this.getReqID();
            let results = await Promise.all([
                this.networkGet(
                    `${this.apiUrl}/api/v3/comic2/${id}?in_mainland=true&request_id=${reqId}&platform=3`,
                    this.headers
                ),
                getFavoriteStatus.bind(this)(id)
            ])

            let data = this.readResponse('详情', results[0]);
            let comicData = data.comic;

            let title = comicData.name;
            let cover = comicData.cover;
            let authors = comicData.author.map(e => e.name);
            // author_path_word_dict长度限制为最大100
            if (Object.keys(this.author_path_word_dict).length > 100) {
                this.author_path_word_dict = {};
            }
            // 储存author对应的path_word
            comicData.author.forEach(e => (this.author_path_word_dict[e.name] = e.path_word));
            let tags = comicData.theme.map(e => e?.name).filter(name => name !== undefined && name !== null);
            let updateTime = comicData.datetime_updated ? comicData.datetime_updated : "";
            let description = comicData.brief;
            let chapters = await getChapters(id, data.groups);
            let status = comicData.status.display;

            return {
                title: title,
                cover: cover,
                description: description,
                tags: {
                    "作者": authors,
                    "更新": [updateTime],
                    "标签": tags,
                    "状态": [status],
                },
                chapters: chapters,
                isFavorite: results[1],
                subId: comicData.uuid
            }
        },
        loadEp: async (comicId, epId) => {
            if (this.useWebReader) return this.webEpisode(comicId, epId);
            const reqId = await this.getReqID();
            const res = await this.networkGet(
                `${this.apiUrl}/api/v3/comic/${comicId}/chapter2/${epId}?in_mainland=true&request_id=${reqId}`,
                this.headers
            );
            const chapter = this.readResponse('章节', res).chapter;
            const contents = chapter?.contents;
            const orders = chapter?.words;
            if (!Array.isArray(contents) || !contents.length || !Array.isArray(orders) ||
                orders.length !== contents.length || contents.some(e => typeof e?.url !== 'string' || !e.url)) {
                this.readingError('章节', res, null, '图片列表缺失或格式异常');
            }
            const images = new Array(contents.length);
            for (let i = 0; i < contents.length; i++) {
                images[orders[i]] = contents[i].url.replace(/([./])c\d+x\.[a-zA-Z]+$/, `$1c${this.imageQuality}x.webp`);
            }
            return { images };
        },
        loadComments: async (comicId, subId, page, replyTo) => {
            let url = `${this.apiUrl}/api/v3/comments?comic_id=${subId}&limit=20&offset=${(page - 1) * 20}`;
            if (replyTo) {
                url = url + `&reply_id=${replyTo}&_update=true`;
            }
            let res = await this.networkGet(
                url,
                this.headers,
            );

            if (res.status !== 200) {
                if (res.status === 210) {
                    throw "210：注冊用戶一天可以發5條評論"
                }
                throw `Invalid status code: ${res.status}`;
            }

            let data = JSON.parse(res.body);

            let total = data.results.total;

            return {
                comments: data.results.list.map(e => {
                    return {
                        userName: replyTo ? `${e.user_name}  👉  ${e.parent_user_name}` : e.user_name, // 拷贝的回复页并没有楼中楼（所有回复都在一个response中），但会显示谁回复了谁。所以加上👉显示。
                        avatar: e.user_avatar,
                        content: e.comment,
                        time: e.create_at,
                        replyCount: e.count,
                        id: e.id,
                    }
                }),
                maxPage: (total - (total % 20)) / 20 + 1,
            }
        },
        sendComment: async (comicId, subId, content, replyTo) => {
            let token = this.loadData("token");
            if (!token) {
                throw "未登录"
            }
            if (!replyTo) {
                replyTo = '';
            }
            let res = await this.networkPost(
                `${this.apiUrl}/api/v3/member/comment`,
                {
                    ...this.headers,
                    "Content-Type": "application/x-www-form-urlencoded;charset=utf-8",
                },
                `comic_id=${subId}&comment=${encodeURIComponent(content)}&reply_id=${replyTo}`,
            );

            if (res.status === 401) {
                error(`Login expired`);
                return;
            }

            if (res.status !== 200) {
                throw `Invalid status code: ${res.status}`;
            } else {
                return "ok"
            }
        },
        loadChapterComments: async (comicId, epId, page, replyTo) => {
            let url = `${this.apiUrl}/api/v3/roasts?chapter_id=${epId}&limit=20&offset=${(page - 1) * 20}`;
            let res = await this.networkGet(
                url,
                this.headers,
            );

            if (res.status !== 200) {
                throw `Invalid status code: ${res.status}`;
            }

            let data = JSON.parse(res.body);

            let total = data.results.total;

            return {
                comments: data.results.list.map(e => {
                    return {
                        userName: e.user_name,
                        avatar: e.user_avatar,
                        content: e.comment,
                        time: e.create_at,
                        replyCount: null,
                        id: null,
                    }
                }),
                maxPage: (total - (total % 20)) / 20 + 1,
            }
        },
        sendChapterComment: async (comicId, epId, content, replyTo) => {
            let token = this.loadData("token");
            if (!token) {
                throw "未登录"
            }
            let res = await this.networkPost(
                `${this.apiUrl}/api/v3/member/roast`,
                {
                    ...this.headers,
                    "Content-Type": "application/x-www-form-urlencoded;charset=utf-8",
                },
                `chapter_id=${epId}&roast=${encodeURIComponent(content)}`,
            );

            if (res.status === 401) {
                throw `Login expired`;
            }

            if (res.status !== 200) {
                if (res.status === 210) {
                    throw `210:评论过于频繁或评论内容过短过长`;
                }
                throw `Invalid status code: ${res.status}`;
            } else {
                return "ok"
            }
        },
        onClickTag: (namespace, tag) => {
            if (namespace === "标签") {
                return {
                    // 'search' or 'category'
                    action: 'category',
                    keyword: `${tag}`,
                    // {string?} only for category action
                    param: null,
                }
            }
            if (namespace === "作者") {
                return {
                    // 'search' or 'category'
                    action: 'search',
                    keyword: `${namespace}:${tag}`,
                    // {string?} only for category action
                    param: null,
                }
            }
            throw "未支持此类Tag检索"
        }
    }

    settings = {
        reading_mode: {
            title: "阅读方式（重新打开漫画生效）",
            type: "select",
            options: [
                { value: 'web', text: '网页版（默认，使用网页提供的图片）' },
                { value: 'app', text: '客户端 API（支持线路和画质切换）' }
            ],
            default: 'web'
        },
        favorites_ordering: {
            title: "收藏排序方式",
            type: "select",
            options: [
                {
                    value: '-datetime_updated',
                    text: '更新时间'
                },
                {
                    value: '-datetime_modifier',
                    text: '收藏时间'
                },
                {
                    value: '-datetime_browse',
                    text: '阅读时间'
                }
            ],
            default: '-datetime_updated',
        },
        region: {
            title: "CDN线路（客户端 API）",
            type: "select",
            options: [
                {
                    value: "1",
                    text: '大陆线路'
                },
                {
                    value: "0",
                    text: '海外线路'
                },
            ],
            default: CopyManga.defaultCopyRegion,
        },
        image_quality: {
            title: "图片质量（客户端 API）",
            type: "select",
            options: [
                {
                    value: '800',
                    text: '低 (800)'
                },
                {
                    value: '1200',
                    text: '中 (1200)'
                },
                {
                    value: '1500',
                    text: '高 (1500)'
                }
            ],
            default: CopyManga.defaultImageQuality,
        },
        search_api: {
            title: "搜索方式",
            type: "select",
            options: [
                {
                    value: 'baseAPI',
                    text: '基础API'
                },
                {
                    value: 'webAPI',
                    text: '网页端API'
                }
            ],
            default: 'baseAPI'
        },
        base_url: {
            title: "API地址",
            type: "input",
            validator: '^(?!:\\/\\/)(?=.{1,253})([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\\.)+[a-zA-Z]{2,}$',
            default: CopyManga.defaultApiUrl,
        },
        clear_device_info: {
            title: "清除设备信息",
            type: "callback",
            buttonText: "点击清除设备信息",
            callback: () => {
                this.clearDeviceInfo();
                this.refreshAppApi();
            }
        },
        auto_clear_device_info: {
            title: "每次请求后自动清除设备信息",
            type: "switch",
            default: false,
        },
        // version: {
        //     title: "拷贝版本（重启APP生效）",
        //     type: "input",
        //     default: CopyManga.defaultCopyVersion,
        // },
        // platform: {
        //     title: "平台代号（重启APP生效）",
        //     type: "input",
        //     validator: '^\\d+(?:\\.\\d+)*$',
        //     default: CopyManga.defaultCopyPlatform,
        // },
    }

    /**
     * Check if the current app version is after the target version
     * @param target {string} target version
     * @returns {boolean} true if the current app version is after the target version
     */
    isAppVersionAfter(target) {
        let current = APP.version
        let targetArr = target.split('.')
        let currentArr = current.split('.')
        for (let i = 0; i < 3; i++) {
            if (parseInt(currentArr[i]) < parseInt(targetArr[i])) {
                return false
            }
        }
        return true
    }

    async refreshSearchApi() {
        let url = "https://www.copy20.com/search"
        let res = await fetch(url)
        let searchApi = ""
        if (res.status === 200) {
            let text = await res.text()
            let match = text.match(/const countApi = "([^"]+)"/)
            if (match && match[1]) {
                CopyManga.searchApi = match[1]
            }
        }
    }

    async refreshAppApi() {
        const url = "https://api.copy-manga.com/api/v3/system/network2?platform=3"
        let res;
        try {
            res = await fetch(url, { headers: this.headers });
        } finally {
            this.afterRequest();
        }
        if (res.status === 200) {
            let data = await res.json();
            this.settings.base_url = data.results.api[0][0];
        }
    }
}
