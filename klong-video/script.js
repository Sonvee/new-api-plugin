/**
 * 由应用调用 main(params)，无需手动调用；按需从 params 解构，新增参数不影响现有写法。
 * 请求配置和请求体按字段换行，嵌套对象分层缩进；长条件、循环及链式处理分行书写。
 * @param {object} params 本次调用的全部参数
 * @param {'image'|'video'|'text'|'audio'} params.capability 当前用途
 * @param {string} params.model 模型名称，不含渠道前缀
 * @param {string} params.baseUrl 渠道服务地址
 * @param {string} params.apiKey 渠道密钥，勿写死在源码中
 * @param {string} params.prompt 本次提示词；生图时已包含系统提示词
 * @param {string} params.systemPrompt 原始系统提示词
 * @param {string} params.reasoningEffort 文本思考程度，auto 表示自动
 * @param {string[]} params.images 参考图片原始链接（http / blob / data URL），按输入顺序排列
 * @param {string[]} params.videos 参考视频原始链接（http / blob / data URL），按输入顺序排列
 * @param {string[]} params.audios 参考音频原始链接（http / blob / data URL），按输入顺序排列
 * 素材不预先下载或转换；需要文件或 Base64 时由脚本调用 utils.toBlob / utils.toDataUrl。
 * @param {Array<{role:string,content:string|Array<object>}>} params.messages 文本对话消息，含系统消息
 * @param {string|undefined} params.taskId 视频创建时未设置；查询时为创建返回的 id
 * @param {AbortSignal|undefined} params.signal 取消信号；utils 中的请求自动携带
 * @param {object} params.options 当前用途的生成设置；视频任务查询时为空
 * @param {string} params.options.mode frames 首尾帧；reference 多素材参考
 * @param {string} params.options.seconds 视频时长，单位秒
 * @param {string|null} params.options.size 视频像素尺寸；自动时为 null
 * @param {string} params.options.resolution 视频分辨率，如 720p、1080p
 * @param {string} params.options.ratio 视频比例，如 16:9
 * @param {boolean} params.options.generateAudio 是否生成音频
 * @param {boolean} params.options.watermark 是否添加水印
 * @param {object} params.utils 辅助方法，所有请求自动使用渠道代理与取消信号
 * @param {object} params.utils.http 自动使用渠道密钥的请求方法
 * @param {function(string, object=, object=):Promise<unknown>} params.utils.http.post post(path, body, {headers,params,responseType})，自动 Bearer 鉴权，未带版本前缀时接 /v1
 * @param {function(string, object=):Promise<unknown>} params.utils.http.get get(path, {headers,params,responseType})，自动 Bearer 鉴权，未带版本前缀时接 /v1
 * @param {function(string):string} params.utils.http.url url(path)，未带版本前缀时自动补 /v1
 * @param {function(object):Promise<unknown>} params.utils.request request({method,url,headers,data,params,responseType,timeout})，自行设置鉴权；相对地址不加 /v1
 * @param {function(object, function):Promise<void>} params.utils.stream stream({url,headers,data}, onEvent)，逐个读取 SSE / JSON 事件，自行设置鉴权
 * @param {(function(string):void)|undefined} params.utils.onDelta 文本用途使用；传截至目前的完整文本
 * @param {function(function, function, object=):Promise<unknown>} params.utils.poll poll(request, extract, {intervalMs,timeoutMs})，extract 返回 null / undefined / false 时继续；默认间隔 2500ms、超时 300000ms
 * @param {function(number):Promise<void>} params.utils.sleep sleep(ms)，可取消的等待
 * @param {function(string|Blob):Promise<Blob>} params.utils.toBlob 将 URL / data URL / File 转成 Blob
 * @param {function(string|Blob):Promise<string>} params.utils.toDataUrl 将 URL / Blob / File 转成 data URL
 * @param {function(string|Blob):Promise<string>} params.utils.toPublicUrl 已有公网 URL 原样返回；其他素材上传至设置中的 S3 兼容对象存储，返回公开链接；未配置时提示补全设置
 * @param {function(string):Promise<string[]>} params.utils.markdownImages 提取 Markdown 中的图片链接（含引用式图片）
 * @param {function(string):Promise<string[]>} params.utils.markdownLinks 提取 Markdown 中的普通链接（含引用式链接与自动链接）
 * @returns {Promise<object>} 创建返回 {id}，查询返回 {status:'pending'|'failed'} 或 {status:'completed',result:{blob}}
 */
async function main(params) {
    const { model, prompt, images, videos, audios, taskId, options, utils } = params;
    // taskId 为空时创建任务；有值时查询一次，应用负责持续查询与恢复。
    async function assetSource(value) {
        if (
            typeof value === "string" &&
            (/^https?:\/\//i.test(value) || /^data:/i.test(value))
        ) {
            return value;
        }
        return await utils.toDataUrl(value);
    }
    function unwrap(payload) {
        if (taskId && (payload.status === "failed" || payload.status === "cancelled")) {
            return payload;
        }
        if (
            payload.error ||
            (payload.code !== undefined && payload.code !== 0 && payload.code !== "0")
        ) {
            throw new Error("video request failed");
        }
        return payload.code !== undefined ? payload.data : payload;
    }
    if (taskId) {
        const taskPath = "/videos/" + encodeURIComponent(taskId);
        const state = unwrap(await utils.http.get(taskPath));
        if (state.status === "failed" || state.status === "cancelled") {
            return { status: "failed" };
        }
        if (state.status === "completed") {
            const content = await utils.http.get(taskPath + "/content", {
                responseType: "blob",
            });
            return {
                status: "completed",
                result: {
                    blob: content?.data ?? content,
                },
            };
        }
        return { status: "pending" };
    }

    const body = { model, prompt };
    const seconds = options.seconds ?? options.duration;
    if (seconds !== undefined && seconds !== null) {
        body.seconds = seconds;
    }
    if (options.resolution !== undefined && options.resolution !== null) {
        body.resolution = options.resolution;
    }
    const ratio = options.ratio ?? options.aspect_ratio;
    if (ratio !== undefined && ratio !== null) {
        body.aspect_ratio = ratio;
    }
    const taskMode = options.task_mode ?? options.omni_reference_task_type;
    if (taskMode !== undefined && taskMode !== null) {
        body.task_mode = taskMode;
    }

    const referenceImages = [];
    if (options.mode === "frames" && images.length) {
        body.first_frame = await assetSource(images[0]);
        if (images.length > 1) {
            body.last_frame = await assetSource(images[images.length - 1]);
            referenceImages.push(...images.slice(1, -1));
        }
    } else if (options.mode === "reference") {
        referenceImages.push(...images);
    } else if (images.length === 1 && !videos.length && !audios.length) {
        body.input_reference = await assetSource(images[0]);
    } else {
        referenceImages.push(...images);
    }

    const references = [];
    for (const image of referenceImages) {
        references.push({ type: "image", source: await assetSource(image) });
    }
    for (const video of videos) {
        references.push({ type: "video", source: await assetSource(video) });
    }
    for (const audio of audios) {
        references.push({ type: "audio", source: await assetSource(audio) });
    }
    if (references.length) {
        body.references = references;
    }

    const created = unwrap(await utils.http.post("/videos", body));
    return { id: created.id };
}
