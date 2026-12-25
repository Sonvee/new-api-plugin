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
 * @param {Array<string|Blob>} params.images 参考图片原始链接或文件，按输入顺序排列
 * @param {Array<string|Blob>} params.videos 参考视频原始链接或文件，按输入顺序排列
 * @param {Array<string|Blob>} params.audios 参考音频原始链接或文件，按输入顺序排列
 * 参考素材通过 utils.toPublicUrl 转为公网链接后提交。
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
 * @param {string|undefined} params.options.billingMode 上游计费方式，省略时使用上游默认值
 * @param {number|undefined} params.options.maxCost 上游费用上限，单位人民币
 * @param {string|undefined} params.options.idempotencyKey 同一次提交重试时可复用的幂等键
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
 * @returns {Promise<object|string|Blob>} 创建返回 {id}；查询返回 {status:'pending'|'failed'} 或 {status:'completed',result:{url}}；同步完成也可返回 URL / Blob
 */
async function main(params) {
    const {
        model,
        prompt,
        images = [],
        videos = [],
        audios = [],
        taskId,
        options = {},
        utils,
    } = params;
    const videosPath = '/videos';
    const unwrap = (response) => response?.data ?? response;

    if (taskId) {
        let task;
        try {
            const response = await utils.http.get(videosPath + '/' + encodeURIComponent(taskId));
            task = unwrap(response);
        } catch (error) {
            const status = error?.response?.status ?? error?.status;
            if (status === 503) {
                return { status: 'pending' };
            }
            throw error;
        }

        if (task?.status === 'processing') {
            return { status: 'pending' };
        }
        if (task?.status === 'failed' || task?.status === 'cancelled') {
            const message = task.status === 'cancelled' ? '视频任务已取消' : '视频任务失败';
            return {
                status: 'failed',
                error: task.error_message || task.error_code || message,
            };
        }
        if (task?.status !== 'completed') {
            throw new Error('无法识别的视频任务状态：' + (task?.status ?? '缺失'));
        }

        const url = task.content_url || task.download_url;
        if (!url) {
            throw new Error('视频任务已完成，响应缺少成片地址');
        }
        return {
            status: 'completed',
            result: { url },
        };
    }

    const {
        seconds,
        size,
        resolution,
        ratio,
        billingMode,
        maxCost,
        idempotencyKey,
    } = options;

    const files = [];
    for (const source of [...images, ...videos, ...audios]) {
        if (source == null || (typeof source === 'string' && !source.trim())) {
            continue;
        }
        const url = await utils.toPublicUrl(source);
        files.push({ url });
    }

    const body = {
        model,
        prompt,
        files,
    };
    if (seconds !== undefined && seconds !== '') {
        const numericSeconds = typeof seconds === 'string' && seconds.trim() ? Number(seconds) : NaN;
        body.seconds = Number.isFinite(numericSeconds) ? numericSeconds : seconds;
    }
    if (size != null && size !== '') {
        body.size = size;
    }
    if (resolution != null && resolution !== '') {
        body.resolution = resolution;
    }
    if (ratio != null && ratio !== '') {
        body.ratio = ratio;
    }
    if (billingMode !== undefined) {
        body.billing_mode = billingMode;
    }
    if (maxCost !== undefined) {
        body.max_cost = maxCost;
    }

    const key = idempotencyKey || 'canvas-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
    const response = await utils.http.post(videosPath, body, {
        headers: {
            'Idempotency-Key': key,
        },
    });
    const task = unwrap(response);
    if (typeof task?.id !== 'string' || !task.id.trim()) {
        throw new Error('视频提交响应缺少任务 ID');
    }
    return { id: task.id };
}
