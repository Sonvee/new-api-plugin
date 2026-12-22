# JL-minimax-video-h3-768p · 视频 API

令牌分组　【视频+图片】通用

官网 MiniMax H3 · 768P · 4-15秒 · 9图/3视频/3音频，音频总时长不超15秒 · 默认生成音频，统一协议可传 options.generate_audio=false 关闭 · 按秒计费

完整接口说明以 [最新 MiniMax 视频接口文档](../../minimax-video/docs/第三方视频接口文档minimax.md) 为准。本文件保留旧版调用示例。素材可使用 HTTPS 或 Data URL、裸 Base64，也可按最新文档通过 multipart 上传文件。运行创建请求会产生实际调用，请只运行一种示例。

参考音频总长不超过 15 秒。本型号的示例覆盖普通多素材参考，未开放原厂协议中的指定首尾帧。

## 两种写法对照 · 文生视频

用途 ｜ 本站归一化 ｜ 原厂路径写法

创建地址 ｜ POST /v1/videos ｜ POST /v2/video_generation

查询地址 ｜ GET /v1/videos/{id} ｜ GET /v2/query/video_generation/{id}

任务号 ｜ id ｜ task_id

任务状态 ｜ status ｜ task.status

完整型号 ｜ model ｜ model

协议 ｜ version = video.v1 ｜ 省略 version

提示词 ｜ prompt ｜ content[].text

输出秒数 ｜ duration_seconds ｜ duration

画质 ｜ resolution ｜ resolution

画幅 ｜ aspect_ratio ｜ ratio

参考图 ｜ media_inputs[] · image / reference ｜ content[].role = reference_image

参考视频 ｜ media_inputs[] · video / reference ｜ content[].role = reference_video

参考音频 ｜ media_inputs[] · audio / audio_reference ｜ content[].role = reference_audio

生成音轨 ｜ options.generate_audio ｜ generate_audio

## 本站归一化协议

写入 version 为 video.v1，提示词用 prompt，秒数用 duration_seconds。添加素材时用 media_inputs 数组。切换型号时请核对画质、秒数与参考素材限制。

### 创建与查询地址

POST https://api.yy2img.ai/v1/videos

GET https://api.yy2img.ai/v1/videos/{id}

GET https://api.yy2img.ai/v1/videos/{id}/content

### 请求字段

version ｜ string ｜ 固定值 ｜ video.v1，使用本站归一化协议。

model ｜ string ｜ 必填 ｜ JL-minimax-video-h3-768p，请保留大小写与完整后缀

prompt ｜ string ｜ 必填 ｜ 描述主体、环境、动作和镜头。

duration_seconds ｜ integer ｜ 必填 ｜ 4–15 秒，填写整数秒。

resolution ｜ string ｜ 建议填写 ｜ 768p，默认 768p

aspect_ratio ｜ string ｜ 可选 ｜ 16:9、9:16、1:1、4:3、3:4

media_inputs ｜ object[] ｜ 可选 ｜ 每项填写 kind、role，并从 url、base64、file 中选择一种素材来源。完整格式与 multipart 上传要求见最新接口文档。

media_inputs[].kind = image ｜ string ｜ 按场景 ｜ 参考图最多 9 张。role 填 reference。

media_inputs[].kind = video ｜ string ｜ 按场景 ｜ 参考视频最多 3 段。role 填 reference。

media_inputs[].kind = audio ｜ string ｜ 按场景 ｜ 参考音频最多 3 段。role 填 audio_reference。

options.generate_audio ｜ boolean ｜ 可选 ｜ true 开启生成音轨，false 关闭

### 文生视频

用提示词描述主体、动作和镜头，无需上传素材。

```bash
curl -sS -X POST 'https://api.yy2img.ai/v1/videos' \
  -H "Authorization: Bearer $NEW_API_KEY" \
  -H "Content-Type: application/json" \
  --data-binary @- <<'JSON'
{
  "version": "video.v1",
  "model": "JL-minimax-video-h3-768p",
  "prompt": "清晨湖面，一只纸船缓缓漂过，镜头跟随纸船向前推进。",
  "duration_seconds": 5,
  "resolution": "768p",
  "aspect_ratio": "16:9",
  "options": {
    "generate_audio": true
  }
}
JSON
```

### 参考图

参考图用于指导主体与画面风格。

```bash
curl -sS -X POST 'https://api.yy2img.ai/v1/videos' \
  -H "Authorization: Bearer $NEW_API_KEY" \
  -H "Content-Type: application/json" \
  --data-binary @- <<'JSON'
{
  "version": "video.v1",
  "model": "JL-minimax-video-h3-768p",
  "prompt": "让图中的纸船驶过石桥，保持船身纹理。",
  "duration_seconds": 6,
  "resolution": "768p",
  "aspect_ratio": "16:9",
  "media_inputs": [
    {
      "kind": "image",
      "role": "reference",
      "url": "https://media.example.org/boat.jpg"
    }
  ]
}
JSON
```

### 综合参考

按素材类型分别指定用途。替换示例中的每个文件地址。

```bash
curl -sS -X POST 'https://api.yy2img.ai/v1/videos' \
  -H "Authorization: Bearer $NEW_API_KEY" \
  -H "Content-Type: application/json" \
  --data-binary @- <<'JSON'
{
  "model": "JL-minimax-video-h3-768p",
  "version": "video.v1",
  "duration_seconds": 6,
  "prompt": "纸船驶过湖面 @image1 @video1 @audio1",
  "media_inputs": [
    {
      "kind": "image",
      "role": "reference",
      "url": "https://media.example.org/image0.jpg"
    },
    {
      "kind": "video",
      "role": "reference",
      "url": "https://media.example.org/video0.mp4"
    },
    {
      "kind": "audio",
      "role": "audio_reference",
      "url": "https://media.example.org/audio0.mp3"
    }
  ],
  "resolution": "768p",
  "aspect_ratio": "16:9",
  "options": {
    "generate_audio": false
  }
}
JSON
```

### 关闭音轨

使用布尔值 false 关闭自动生成的音轨，不能写成带引号的字符串。

```bash
curl -sS -X POST 'https://api.yy2img.ai/v1/videos' \
  -H "Authorization: Bearer $NEW_API_KEY" \
  -H "Content-Type: application/json" \
  --data-binary @- <<'JSON'
{
  "version": "video.v1",
  "model": "JL-minimax-video-h3-768p",
  "prompt": "清晨湖面，一只纸船缓缓漂过，镜头跟随纸船向前推进。",
  "duration_seconds": 5,
  "resolution": "768p",
  "aspect_ratio": "16:9",
  "options": {
    "generate_audio": false
  }
}
JSON
```

### 查询与取片

从创建响应取 id，保存为 TASK_ID。每 5 至 10 秒查询一次，读取 status。queued / in_progress 表示等待中。成功时为 completed，按任务号下载。failed 时检查 error.message 或错误详情。

创建响应示意

```json
{
  "id": "task_abc123",
  "object": "video",
  "model": "JL-minimax-video-h3-768p",
  "status": "queued"
}
```

将 task_abc123 换成创建返回的任务号。

```bash
export TASK_ID='task_abc123'
curl -sS -H "Authorization: Bearer $NEW_API_KEY" "https://api.yy2img.ai/v1/videos/$TASK_ID"
```

查询成功示意

```json
{
  "id": "task_abc123",
  "model": "JL-minimax-video-h3-768p",
  "status": "completed"
}
```

用创建任务的同一枚本站令牌，以 Bearer 方式下载。返回二进制文件或重定向。成片地址需要鉴权，请勿把密钥拼进 URL。

```bash
curl -fSL -H "Authorization: Bearer $NEW_API_KEY" "https://api.yy2img.ai/v1/videos/$TASK_ID/content" -o video.mp4
```

### Python 完整流程 · 文生视频

```python
import json, os, time
from urllib.parse import quote
import requests

base = "https://api.yy2img.ai"
token = os.environ["NEW_API_KEY"]
auth = {"Authorization": "Bearer " + token}
payload = json.loads(r'''{
  "version": "video.v1",
  "model": "JL-minimax-video-h3-768p",
  "prompt": "清晨湖面，一只纸船缓缓漂过，镜头跟随纸船向前推进。",
  "duration_seconds": 5,
  "resolution": "768p",
  "aspect_ratio": "16:9",
  "options": {
    "generate_audio": true
  }
}''')
def receive(r):
    if not r.ok:
        raise RuntimeError(f"HTTP {r.status_code} {r.text[:600]}")
    return r.json()

created = receive(requests.post(base + "/v1/videos", headers={**auth}, json=payload, timeout=120))
task_id = created["id"]
print("任务号", task_id, flush=True)
tid = quote(str(task_id), safe="")
for _ in range(360):
    time.sleep(8)
    result = receive(requests.get(base + "/v1/videos/" + tid, headers=auth, timeout=60))
    status = result["status"]
    if status == "completed":
        break
    if status in ("failed", "UNKNOWN", "CANCELED", "cancelled", "expired"):
        raise RuntimeError(result)
else:
    raise TimeoutError(f"请继续查询原任务 {task_id}，不要重复创建")

with requests.get(base + "/v1/videos/" + tid + "/content", headers={"Authorization": "Bearer " + token}, stream=True, timeout=180) as r:
    r.raise_for_status()
    with open("video.mp4", "wb") as output:
        for chunk in r.iter_content(1024 * 256):
            output.write(chunk)
```

## 原厂 API 路径

MiniMax H3 的异步创建与单任务查询。使用本站域名、本站令牌和本页完整模型 ID。使用 content 数组和默认 task 格式。可按示例混合普通参考素材，暂不提供指定首尾帧。仅覆盖本页列明的参数与返回字段。

[原厂说明](https://platform.minimaxi.com/docs/api-reference/video-generation-v2-create)

### 创建与查询地址

POST https://api.yy2img.ai/v2/video_generation

GET https://api.yy2img.ai/v2/query/video_generation/{id}

GET https://api.yy2img.ai/v1/videos/{id}/content

### 请求字段

model ｜ string ｜ 必填 ｜ JL-minimax-video-h3-768p，完整填写并保留大小写。

content ｜ object[] ｜ 必填 ｜ 一个文本块及可选的素材块。每个块用 type 指定类型。

content[].text ｜ string ｜ 必填 ｜ 使用 type=text。描述主体、环境、动作和镜头。

duration ｜ integer ｜ 必填 ｜ 4–15 秒，填写整数秒。

resolution ｜ string ｜ 建议填写 ｜ 768P，默认 768P

ratio ｜ string ｜ 可选 ｜ 16:9、9:16、1:1、4:3、3:4

content[].image_url.url ｜ string ｜ 按场景 ｜ 参考图最多 9 张。type 填 image_url，role 填 reference_image。

content[].video_url.url ｜ string ｜ 按场景 ｜ 参考视频最多 3 段。type 填 video_url，role 填 reference_video。

content[].audio_url.url ｜ string ｜ 按场景 ｜ 参考音频最多 3 段。type 填 audio_url，role 填 reference_audio。

generate_audio ｜ boolean ｜ 可选 ｜ true 开启生成音轨，false 关闭

### 文生视频

用提示词描述主体、动作和镜头，无需上传素材。

```bash
curl -sS -X POST 'https://api.yy2img.ai/v2/video_generation' \
  -H "Authorization: Bearer $NEW_API_KEY" \
  -H "Content-Type: application/json" \
  --data-binary @- <<'JSON'
{
  "model": "JL-minimax-video-h3-768p",
  "content": [
    {
      "type": "text",
      "text": "清晨湖面，一只纸船缓缓漂过，镜头跟随纸船向前推进。"
    }
  ],
  "duration": 5,
  "resolution": "768P",
  "ratio": "16:9",
  "generate_audio": true
}
JSON
```

### 参考图

参考图用于指导主体与画面风格。

```bash
curl -sS -X POST 'https://api.yy2img.ai/v2/video_generation' \
  -H "Authorization: Bearer $NEW_API_KEY" \
  -H "Content-Type: application/json" \
  --data-binary @- <<'JSON'
{
  "model": "JL-minimax-video-h3-768p",
  "content": [
    {
      "type": "text",
      "text": "让图中的纸船驶过石桥，保持船身纹理。"
    },
    {
      "type": "image_url",
      "role": "reference_image",
      "image_url": {
        "url": "https://media.example.org/boat.jpg"
      }
    }
  ],
  "duration": 6,
  "resolution": "768P",
  "ratio": "16:9"
}
JSON
```

### 综合参考

按素材类型分别指定用途。替换示例中的每个文件地址。

```bash
curl -sS -X POST 'https://api.yy2img.ai/v2/video_generation' \
  -H "Authorization: Bearer $NEW_API_KEY" \
  -H "Content-Type: application/json" \
  --data-binary @- <<'JSON'
{
  "model": "JL-minimax-video-h3-768p",
  "content": [
    {
      "type": "text",
      "text": "纸船驶过湖面 @image1 @video1 @audio1"
    },
    {
      "type": "image_url",
      "role": "reference_image",
      "image_url": {
        "url": "https://media.example.org/image0.jpg"
      }
    },
    {
      "type": "video_url",
      "role": "reference_video",
      "video_url": {
        "url": "https://media.example.org/video0.mp4"
      }
    },
    {
      "type": "audio_url",
      "role": "reference_audio",
      "audio_url": {
        "url": "https://media.example.org/audio0.mp3"
      }
    }
  ],
  "duration": 6,
  "resolution": "768P",
  "ratio": "16:9",
  "generate_audio": false
}
JSON
```

### 关闭音轨

使用布尔值 false 关闭自动生成的音轨，不能写成带引号的字符串。

```bash
curl -sS -X POST 'https://api.yy2img.ai/v2/video_generation' \
  -H "Authorization: Bearer $NEW_API_KEY" \
  -H "Content-Type: application/json" \
  --data-binary @- <<'JSON'
{
  "model": "JL-minimax-video-h3-768p",
  "content": [
    {
      "type": "text",
      "text": "清晨湖面，一只纸船缓缓漂过，镜头跟随纸船向前推进。"
    }
  ],
  "duration": 5,
  "resolution": "768P",
  "ratio": "16:9",
  "generate_audio": false
}
JSON
```

### 查询与取片

从创建响应取 task_id，保存为 TASK_ID。每 5 至 10 秒查询一次，读取 task.status。queued / running 表示等待中。成功时为 succeeded，成片地址见 task.content.url。failed 时检查 task.error.message 或错误详情。

创建响应示意

```json
{
  "task_id": "task_abc123"
}
```

将 task_abc123 换成创建返回的任务号。

```bash
export TASK_ID='task_abc123'
curl -sS -H "Authorization: Bearer $NEW_API_KEY" "https://api.yy2img.ai/v2/query/video_generation/$TASK_ID"
```

查询成功示意

```json
{
  "task": {
    "id": "task_abc123",
    "status": "succeeded",
    "content": {
      "url": "https://api.yy2img.ai/v1/videos/task_abc123/content"
    }
  }
}
```

用创建任务的同一枚本站令牌，以 Bearer 方式下载。返回二进制文件或重定向。成片地址需要鉴权，请勿把密钥拼进 URL。

```bash
curl -fSL -H "Authorization: Bearer $NEW_API_KEY" "https://api.yy2img.ai/v1/videos/$TASK_ID/content" -o video.mp4
```

### Python 完整流程 · 文生视频

```python
import json, os, time
from urllib.parse import quote
import requests

base = "https://api.yy2img.ai"
token = os.environ["NEW_API_KEY"]
auth = {"Authorization": "Bearer " + token}
payload = json.loads(r'''{
  "model": "JL-minimax-video-h3-768p",
  "content": [
    {
      "type": "text",
      "text": "清晨湖面，一只纸船缓缓漂过，镜头跟随纸船向前推进。"
    }
  ],
  "duration": 5,
  "resolution": "768P",
  "ratio": "16:9",
  "generate_audio": true
}''')
def receive(r):
    if not r.ok:
        raise RuntimeError(f"HTTP {r.status_code} {r.text[:600]}")
    return r.json()

created = receive(requests.post(base + "/v2/video_generation", headers={**auth}, json=payload, timeout=120))
task_id = created["task_id"]
print("任务号", task_id, flush=True)
tid = quote(str(task_id), safe="")
for _ in range(360):
    time.sleep(8)
    result = receive(requests.get(base + "/v2/query/video_generation/" + tid, headers=auth, timeout=60))
    status = result["task"]["status"]
    if status == "succeeded":
        break
    if status in ("failed", "UNKNOWN", "CANCELED", "cancelled", "expired"):
        raise RuntimeError(result)
else:
    raise TimeoutError(f"请继续查询原任务 {task_id}，不要重复创建")

with requests.get(base + "/v1/videos/" + tid + "/content", headers={"Authorization": "Bearer " + token}, stream=True, timeout=180) as r:
    r.raise_for_status()
    with open("video.mp4", "wb") as output:
        for chunk in r.iter_content(1024 * 256):
            output.write(chunk)
```

## 旧版兼容字段

保留原有 /v1/videos 写法，查询按本站格式。将提示词和素材放入同一 content 数组。文本块使用 type=text 和 text，素材块使用对应的 type、role 和嵌套 url。省略 version、顶层 prompt 与 media_inputs。

### 创建与查询地址

POST https://api.yy2img.ai/v1/videos

GET https://api.yy2img.ai/v1/videos/{id}

GET https://api.yy2img.ai/v1/videos/{id}/content

### 请求字段

model ｜ string ｜ 必填 ｜ JL-minimax-video-h3-768p，请保留大小写与完整后缀

content ｜ object[] ｜ 必填 ｜ 一个文本块及可选的素材块。每个块用 type 指定类型。

content[].text ｜ string ｜ 必填 ｜ 使用 type=text。描述主体、环境、动作和镜头。

duration ｜ integer ｜ 必填 ｜ 4–15 秒，填写整数秒。

resolution ｜ string ｜ 建议填写 ｜ 768p，默认 768p

ratio ｜ string ｜ 可选 ｜ 16:9、9:16、1:1、4:3、3:4

content[].image_url.url ｜ string ｜ 按场景 ｜ 参考图最多 9 张。type 填 image_url，role 填 reference_image。

content[].video_url.url ｜ string ｜ 按场景 ｜ 参考视频最多 3 段。type 填 video_url，role 填 reference_video。

content[].audio_url.url ｜ string ｜ 按场景 ｜ 参考音频最多 3 段。type 填 audio_url，role 填 reference_audio。

generate_audio ｜ boolean ｜ 可选 ｜ true 开启生成音轨，false 关闭

### 文生视频

用提示词描述主体、动作和镜头，无需上传素材。

```bash
curl -sS -X POST 'https://api.yy2img.ai/v1/videos' \
  -H "Authorization: Bearer $NEW_API_KEY" \
  -H "Content-Type: application/json" \
  --data-binary @- <<'JSON'
{
  "model": "JL-minimax-video-h3-768p",
  "content": [
    {
      "type": "text",
      "text": "清晨湖面，一只纸船缓缓漂过，镜头跟随纸船向前推进。"
    }
  ],
  "duration": 5,
  "resolution": "768p",
  "ratio": "16:9",
  "generate_audio": true
}
JSON
```

### 参考图

参考图用于指导主体与画面风格。

```bash
curl -sS -X POST 'https://api.yy2img.ai/v1/videos' \
  -H "Authorization: Bearer $NEW_API_KEY" \
  -H "Content-Type: application/json" \
  --data-binary @- <<'JSON'
{
  "model": "JL-minimax-video-h3-768p",
  "content": [
    {
      "type": "text",
      "text": "让图中的纸船驶过石桥，保持船身纹理。"
    },
    {
      "type": "image_url",
      "role": "reference_image",
      "image_url": {
        "url": "https://media.example.org/boat.jpg"
      }
    }
  ],
  "duration": 6,
  "resolution": "768p",
  "ratio": "16:9"
}
JSON
```

### 综合参考

按素材类型分别指定用途。替换示例中的每个文件地址。

```bash
curl -sS -X POST 'https://api.yy2img.ai/v1/videos' \
  -H "Authorization: Bearer $NEW_API_KEY" \
  -H "Content-Type: application/json" \
  --data-binary @- <<'JSON'
{
  "model": "JL-minimax-video-h3-768p",
  "content": [
    {
      "type": "text",
      "text": "纸船驶过湖面 @image1 @video1 @audio1"
    },
    {
      "type": "image_url",
      "role": "reference_image",
      "image_url": {
        "url": "https://media.example.org/image0.jpg"
      }
    },
    {
      "type": "video_url",
      "role": "reference_video",
      "video_url": {
        "url": "https://media.example.org/video0.mp4"
      }
    },
    {
      "type": "audio_url",
      "role": "reference_audio",
      "audio_url": {
        "url": "https://media.example.org/audio0.mp3"
      }
    }
  ],
  "duration": 6,
  "resolution": "768p",
  "ratio": "16:9",
  "generate_audio": false
}
JSON
```

### 关闭音轨

使用布尔值 false 关闭自动生成的音轨，不能写成带引号的字符串。

```bash
curl -sS -X POST 'https://api.yy2img.ai/v1/videos' \
  -H "Authorization: Bearer $NEW_API_KEY" \
  -H "Content-Type: application/json" \
  --data-binary @- <<'JSON'
{
  "model": "JL-minimax-video-h3-768p",
  "content": [
    {
      "type": "text",
      "text": "清晨湖面，一只纸船缓缓漂过，镜头跟随纸船向前推进。"
    }
  ],
  "duration": 5,
  "resolution": "768p",
  "ratio": "16:9",
  "generate_audio": false
}
JSON
```

### 查询与取片

从创建响应取 id，保存为 TASK_ID。每 5 至 10 秒查询一次，读取 status。queued / in_progress 表示等待中。成功时为 completed，按任务号下载。failed 时检查 error.message 或错误详情。

创建响应示意

```json
{
  "id": "task_abc123",
  "object": "video",
  "model": "JL-minimax-video-h3-768p",
  "status": "queued"
}
```

将 task_abc123 换成创建返回的任务号。

```bash
export TASK_ID='task_abc123'
curl -sS -H "Authorization: Bearer $NEW_API_KEY" "https://api.yy2img.ai/v1/videos/$TASK_ID"
```

查询成功示意

```json
{
  "id": "task_abc123",
  "model": "JL-minimax-video-h3-768p",
  "status": "completed"
}
```

用创建任务的同一枚本站令牌，以 Bearer 方式下载。返回二进制文件或重定向。成片地址需要鉴权，请勿把密钥拼进 URL。

```bash
curl -fSL -H "Authorization: Bearer $NEW_API_KEY" "https://api.yy2img.ai/v1/videos/$TASK_ID/content" -o video.mp4
```

### Python 完整流程 · 文生视频

```python
import json, os, time
from urllib.parse import quote
import requests

base = "https://api.yy2img.ai"
token = os.environ["NEW_API_KEY"]
auth = {"Authorization": "Bearer " + token}
payload = json.loads(r'''{
  "model": "JL-minimax-video-h3-768p",
  "content": [
    {
      "type": "text",
      "text": "清晨湖面，一只纸船缓缓漂过，镜头跟随纸船向前推进。"
    }
  ],
  "duration": 5,
  "resolution": "768p",
  "ratio": "16:9",
  "generate_audio": true
}''')
def receive(r):
    if not r.ok:
        raise RuntimeError(f"HTTP {r.status_code} {r.text[:600]}")
    return r.json()

created = receive(requests.post(base + "/v1/videos", headers={**auth}, json=payload, timeout=120))
task_id = created["id"]
print("任务号", task_id, flush=True)
tid = quote(str(task_id), safe="")
for _ in range(360):
    time.sleep(8)
    result = receive(requests.get(base + "/v1/videos/" + tid, headers=auth, timeout=60))
    status = result["status"]
    if status == "completed":
        break
    if status in ("failed", "UNKNOWN", "CANCELED", "cancelled", "expired"):
        raise RuntimeError(result)
else:
    raise TimeoutError(f"请继续查询原任务 {task_id}，不要重复创建")

with requests.get(base + "/v1/videos/" + tid + "/content", headers={"Authorization": "Bearer " + token}, stream=True, timeout=180) as r:
    r.raise_for_status()
    with open("video.mp4", "wb") as output:
        for chunk in r.iter_content(1024 * 256):
            output.write(chunk)
```

## 本站简写

省略 version，使用 prompt、duration、ratio 和对应类型的素材数组。

### 创建与查询地址

POST https://api.yy2img.ai/v1/videos

GET https://api.yy2img.ai/v1/videos/{id}

GET https://api.yy2img.ai/v1/videos/{id}/content

### 请求字段

model ｜ string ｜ 必填 ｜ JL-minimax-video-h3-768p，请保留大小写与完整后缀

prompt ｜ string ｜ 必填 ｜ 描述主体、环境、动作和镜头。

duration ｜ integer ｜ 必填 ｜ 4–15 秒，填写整数秒。

resolution ｜ string ｜ 建议填写 ｜ 768p，默认 768p

ratio ｜ string ｜ 可选 ｜ 16:9、9:16、1:1、4:3、3:4

images ｜ string[] ｜ 按场景 ｜ 参考图最多 9 张。按顺序提交 URL 数组。

videos ｜ string[] ｜ 按场景 ｜ 参考视频最多 3 段。按顺序提交 URL 数组。

audios ｜ string[] ｜ 按场景 ｜ 参考音频最多 3 段。按顺序提交 URL 数组。

enable_audio ｜ boolean ｜ 可选 ｜ true 开启生成音轨，false 关闭

### 文生视频

用提示词描述主体、动作和镜头，无需上传素材。

```bash
curl -sS -X POST 'https://api.yy2img.ai/v1/videos' \
  -H "Authorization: Bearer $NEW_API_KEY" \
  -H "Content-Type: application/json" \
  --data-binary @- <<'JSON'
{
  "model": "JL-minimax-video-h3-768p",
  "prompt": "清晨湖面，一只纸船缓缓漂过，镜头跟随纸船向前推进。",
  "duration": 5,
  "resolution": "768p",
  "ratio": "16:9",
  "enable_audio": true
}
JSON
```

### 参考图

参考图用于指导主体与画面风格。

```bash
curl -sS -X POST 'https://api.yy2img.ai/v1/videos' \
  -H "Authorization: Bearer $NEW_API_KEY" \
  -H "Content-Type: application/json" \
  --data-binary @- <<'JSON'
{
  "model": "JL-minimax-video-h3-768p",
  "prompt": "让图中的纸船驶过石桥，保持船身纹理。",
  "duration": 6,
  "resolution": "768p",
  "ratio": "16:9",
  "images": [
    "https://media.example.org/boat.jpg"
  ]
}
JSON
```

### 综合参考

按素材类型分别指定用途。替换示例中的每个文件地址。

```bash
curl -sS -X POST 'https://api.yy2img.ai/v1/videos' \
  -H "Authorization: Bearer $NEW_API_KEY" \
  -H "Content-Type: application/json" \
  --data-binary @- <<'JSON'
{
  "model": "JL-minimax-video-h3-768p",
  "prompt": "纸船驶过湖面 @image1 @video1 @audio1",
  "duration": 6,
  "resolution": "768p",
  "ratio": "16:9",
  "images": [
    "https://media.example.org/image0.jpg"
  ],
  "videos": [
    "https://media.example.org/video0.mp4"
  ],
  "audios": [
    "https://media.example.org/audio0.mp3"
  ],
  "enable_audio": false
}
JSON
```

### 关闭音轨

使用布尔值 false 关闭自动生成的音轨，不能写成带引号的字符串。

```bash
curl -sS -X POST 'https://api.yy2img.ai/v1/videos' \
  -H "Authorization: Bearer $NEW_API_KEY" \
  -H "Content-Type: application/json" \
  --data-binary @- <<'JSON'
{
  "model": "JL-minimax-video-h3-768p",
  "prompt": "清晨湖面，一只纸船缓缓漂过，镜头跟随纸船向前推进。",
  "duration": 5,
  "resolution": "768p",
  "ratio": "16:9",
  "enable_audio": false
}
JSON
```

### 查询与取片

从创建响应取 id，保存为 TASK_ID。每 5 至 10 秒查询一次，读取 status。queued / in_progress 表示等待中。成功时为 completed，按任务号下载。failed 时检查 error.message 或错误详情。

创建响应示意

```json
{
  "id": "task_abc123",
  "object": "video",
  "model": "JL-minimax-video-h3-768p",
  "status": "queued"
}
```

将 task_abc123 换成创建返回的任务号。

```bash
export TASK_ID='task_abc123'
curl -sS -H "Authorization: Bearer $NEW_API_KEY" "https://api.yy2img.ai/v1/videos/$TASK_ID"
```

查询成功示意

```json
{
  "id": "task_abc123",
  "model": "JL-minimax-video-h3-768p",
  "status": "completed"
}
```

用创建任务的同一枚本站令牌，以 Bearer 方式下载。返回二进制文件或重定向。成片地址需要鉴权，请勿把密钥拼进 URL。

```bash
curl -fSL -H "Authorization: Bearer $NEW_API_KEY" "https://api.yy2img.ai/v1/videos/$TASK_ID/content" -o video.mp4
```

### Python 完整流程 · 文生视频

```python
import json, os, time
from urllib.parse import quote
import requests

base = "https://api.yy2img.ai"
token = os.environ["NEW_API_KEY"]
auth = {"Authorization": "Bearer " + token}
payload = json.loads(r'''{
  "model": "JL-minimax-video-h3-768p",
  "prompt": "清晨湖面，一只纸船缓缓漂过，镜头跟随纸船向前推进。",
  "duration": 5,
  "resolution": "768p",
  "ratio": "16:9",
  "enable_audio": true
}''')
def receive(r):
    if not r.ok:
        raise RuntimeError(f"HTTP {r.status_code} {r.text[:600]}")
    return r.json()

created = receive(requests.post(base + "/v1/videos", headers={**auth}, json=payload, timeout=120))
task_id = created["id"]
print("任务号", task_id, flush=True)
tid = quote(str(task_id), safe="")
for _ in range(360):
    time.sleep(8)
    result = receive(requests.get(base + "/v1/videos/" + tid, headers=auth, timeout=60))
    status = result["status"]
    if status == "completed":
        break
    if status in ("failed", "UNKNOWN", "CANCELED", "cancelled", "expired"):
        raise RuntimeError(result)
else:
    raise TimeoutError(f"请继续查询原任务 {task_id}，不要重复创建")

with requests.get(base + "/v1/videos/" + tid + "/content", headers={"Authorization": "Bearer " + token}, stream=True, timeout=180) as r:
    r.raise_for_status()
    with open("video.mp4", "wb") as output:
        for chunk in r.iter_content(1024 * 256):
            output.write(chunk)
```

## 费用

标准 $0.055 / 秒

## 排查错误

400　核对完整模型 ID、当前协议的字段层级、画质、时长和素材链接。优先查看返回的具体原因，排查时保留请求号。

401 / 403　核对所选协议的鉴权头、本站令牌及所选分组能否调用该型号。不要将令牌放进 URL 或发送给他人。

404　核对地址与任务号。创建、查询、下载分别使用上方对应路径，下载须等待任务完成。

429 / 超时　降低并发并延迟查询。已拿到任务号时继续查询原任务，避免重复提交和扣费。
