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
 * @param {boolean} params.options.generateAudio 是否生成音频；存在时写入 options.generate_audio
 * @param {boolean} params.options.watermark 是否添加水印
 * @param {object} params.utils 辅助方法，所有请求自动使用渠道代理与取消信号
 * @param {object} params.utils.http 自动使用渠道密钥的请求方法
 * @param {function(string, object=, object=):Promise<unknown>} params.utils.http.post post(path, body, {headers,params,responseType})，自动 Bearer 鉴权，相对路径接 /v1
 * @param {function(string, object=):Promise<unknown>} params.utils.http.get get(path, {headers,params,responseType})，自动 Bearer 鉴权，相对路径接 /v1
 * @param {function(string):string} params.utils.http.url url(path)，生成带 /v1 的请求地址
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
        images,
        videos,
        audios,
        taskId,
        options,
        utils,
    } = params;

    const http = utils?.http;
    const scriptError = (code, message, cause) => {
        const errorCause = cause ?? {
            data: {
                error: {
                    message,
                },
            },
        };
        const error = new Error(message, { cause: errorCause });
        error.code = code;
        return error;
    };
    const writeLog = (level, ...details) => {
        if (typeof console === "undefined") {
            return;
        }

        const logger = console[level];

        if (typeof logger === "function") {
            logger.call(console, "[video-script]", ...details);
        }
    };
    const unwrap = (response) => response?.data ?? response;

    writeLog("log", taskId ? "查询视频任务" : "创建视频任务");

    if (taskId) {
        if (typeof http?.get !== "function") {
            throw scriptError("VIDEO_HTTP_GET_MISSING", "缺少查询工具 utils.http.get");
        }

        const encodedTaskId = encodeURIComponent(String(taskId));
        writeLog("log", "请求 GET /videos/{id}");
        const taskResponse = await http.get(
            `/videos/${encodedTaskId}`,
        );
        const task = unwrap(taskResponse);
        const status = String(task?.status ?? "").toLowerCase();
        writeLog("log", "收到视频任务状态", status || "empty");

        if (status === "completed") {
            writeLog("log", "请求 GET /videos/{id}/content");
            const contentResponse = await http.get(
                `/videos/${encodedTaskId}/content`,
                {
                    responseType: "blob",
                },
            );
            const content = unwrap(contentResponse);

            return {
                status: "completed",
                result: {
                    blob: content,
                },
            };
        }

        if (
            status === "failed" ||
            status === "unknown" ||
            status === "canceled" ||
            status === "cancelled" ||
            status === "expired"
        ) {
            return {
                status: "failed",
            };
        }

        return {
            status: "pending",
        };
    }

    if (typeof http?.post !== "function") {
        throw scriptError("VIDEO_HTTP_POST_MISSING", "缺少创建工具 utils.http.post");
    }

    const modelName = String(model ?? "").trim();

    if (!modelName) {
        throw scriptError("VIDEO_MODEL_REQUIRED", "视频模型不能为空");
    }

    const promptText = String(prompt ?? "").trim();

    if (!promptText) {
        throw scriptError("VIDEO_PROMPT_REQUIRED", "视频提示词不能为空");
    }

    const currentOptions = options ?? {};
    const normalizedModelName = modelName.toLowerCase();

    if (
        currentOptions.mode === "frames" &&
        normalizedModelName.includes("minimax") && normalizedModelName.includes("h3")
    ) {
        writeLog(
            "error",
            "当前模型不支持首尾帧模式",
            "MiniMax-H3 不支持指定首尾帧，请切换到多素材参考模式。",
        );
        throw scriptError(
            "VIDEO_FRAMES_UNSUPPORTED",
            "MiniMax-H3 不支持指定首尾帧，请切换到多素材参考模式。",
        );
    }

    const secondsText = String(currentOptions.seconds ?? "").trim();

    if (!secondsText) {
        throw scriptError("VIDEO_DURATION_REQUIRED", "视频时长不能为空");
    }

    const durationSeconds = Number(
        secondsText.replace(/\s*(?:秒|s)$/i, ""),
    );

    if (!Number.isInteger(durationSeconds) || durationSeconds <= 0) {
        throw scriptError("VIDEO_DURATION_INVALID", "视频时长必须为正整数秒");
    }

    const mediaInputs = [];

    const appendMedia = async (
        sources,
        kind,
        roleForIndex,
        label,
    ) => {
        const items = Array.isArray(sources)
            ? sources.filter(Boolean)
            : [];

        for (let index = 0; index < items.length; index += 1) {
            const source = items[index];
            let url;
            writeLog("log", `${label} ${index + 1} 开始处理`);

            try {
                const isStringUrl =
                    typeof source === "string" &&
                    source.trim().length > 0;
                const isBlobUrl =
                    isStringUrl &&
                    /^blob:/i.test(source);

                if (isStringUrl && !isBlobUrl) {
                    url = source;
                } else {
                    url = await utils.toDataUrl(source);
                    writeLog("log", `${label} ${index + 1} 已转为 Base64 Data URL`);
                }
            } catch (cause) {
                const causeMessage =
                    typeof cause?.message === "string"
                        ? cause.message.trim()
                        : typeof cause === "string"
                            ? cause.trim()
                            : "";
                const conversionMessage = `${label}未能转成 Base64 Data URL。`;
                writeLog(
                    "error",
                    `${label} ${index + 1} 转换失败`,
                    causeMessage || "没有可读取的底层错误信息",
                );

                throw scriptError(
                    "VIDEO_MEDIA_CONVERSION_FAILED",
                    causeMessage
                        ? `${conversionMessage} 具体错误：${causeMessage.slice(0, 300)}`
                        : conversionMessage,
                    cause,
                );
            }

            if (typeof url !== "string" || !url.trim()) {
                writeLog("error", `${label} ${index + 1} 未得到可用的素材地址`);
                throw scriptError(
                    "VIDEO_MEDIA_URL_INVALID",
                    `${label}必须是非空字符串地址`,
                );
            }

            mediaInputs.push({
                kind,
                role: roleForIndex(index),
                url,
            });
            writeLog("log", `${label} ${index + 1} 处理完成`);
        }
    };

    const imageRole = (index) => {
        if (currentOptions.mode !== "frames") {
            return "reference";
        }

        if (index === 0) {
            return "first_frame";
        }

        if (index === 1) {
            return "last_frame";
        }

        return "reference";
    };

    await appendMedia(images, "image", imageRole, "参考图片");
    await appendMedia(videos, "video", () => "reference", "参考视频");
    await appendMedia(audios, "audio", () => "audio_reference", "参考音频");

    const body = {
        version: "video.v1",
        model: modelName,
        prompt: promptText,
        duration_seconds: durationSeconds,
    };

    const resolution = String(currentOptions.resolution ?? "").trim();

    if (resolution) {
        body.resolution = resolution;
    }

    const aspectRatio = String(currentOptions.ratio ?? "").trim();

    if (aspectRatio) {
        body.aspect_ratio = aspectRatio;
    }

    if (mediaInputs.length > 0) {
        body.media_inputs = mediaInputs;
    }

    if (typeof currentOptions.generateAudio === "boolean") {
        body.options = {
            generate_audio: currentOptions.generateAudio,
        };
    }

    writeLog("log", "即将请求 POST /videos", {
        mediaCount: mediaInputs.length,
    });

    let createdResponse;

    try {
        createdResponse = await http.post(
            "/videos",
            body,
            {
                headers: {
                    "Content-Type": "application/json",
                },
            },
        );
    } catch (error) {
        writeLog(
            "error",
            "POST /videos 请求失败",
            error?.message ?? String(error),
        );
        throw error;
    }

    const created = unwrap(createdResponse);
    const id = created?.id;
    writeLog("log", "POST /videos 已返回", {
        hasTaskId: Boolean(id),
    });

    if (!id) {
        throw scriptError(
            "VIDEO_TASK_ID_MISSING",
            created?.error?.message ?? created?.message ?? "创建视频任务失败，接口未返回任务 id。",
        );
    }

    return {
        id: String(id),
    };
}
