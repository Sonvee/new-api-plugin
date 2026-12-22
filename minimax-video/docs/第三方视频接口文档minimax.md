# JL-minimax-video-h3-768p · 视频 API

令牌分组　【视频+图片】通用

官网 MiniMax H3 · 768P · 4-15秒 · 9图/3视频/3音频，音频总时长不超15秒 · 默认生成音频，可传 enable_audio=false 关闭

使用本站令牌，在环境变量 NEW_API_KEY 中设置。代码仅供复制。使用链接时请替换示例网址。归一化协议还可直接传 Base64 和文件。运行创建请求会产生实际调用，请只运行一种示例。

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

写入 version 为 video.v1，提示词用 prompt，秒数用 duration_seconds。添加素材时用 media_inputs 数组。切换型号时请核对画质、秒数与参考素材限制。 本地素材可直接随创建请求发送，无需先上传到自己的对象存储。

### 创建与查询地址

POST https://api.yy2img.ai/v1/videos

GET https://api.yy2img.ai/v1/videos/{id}

GET https://api.yy2img.ai/v1/videos/{id}/content

### 请求字段

version ｜ string ｜ 本地素材必填 ｜ 使用 video.v1。已有直链调用可沿用原写法。

model ｜ string ｜ 必填 ｜ JL-minimax-video-h3-768p，请保留大小写与完整后缀

prompt ｜ string ｜ 必填 ｜ 描述主体、环境、动作和镜头。

duration_seconds ｜ integer ｜ 必填 ｜ 4–15 秒，填写整数秒。

resolution ｜ string ｜ 建议填写 ｜ 768p，默认 768p

aspect_ratio ｜ string ｜ 可选 ｜ 16:9、9:16、1:1、4:3、3:4

media_inputs ｜ object[] ｜ 可选 ｜ 每项填写 kind、role，素材来源使用 url、base64、file 三者之一。

media_inputs[].url ｜ string ｜ 三选一 ｜ 可直接读取的 HTTPS 地址，或完整 Data URL，例如 data:image/png;base64,…。网页引用只用网络链接。

media_inputs[].base64 ｜ string ｜ 三选一 ｜ 标准 Base64 内容，不带 data: 前缀，不要换行。保持原素材的 kind 和 role。

media_inputs[].mime_type ｜ string ｜ 可选 ｜ 仅与 base64 一起使用。例如 image/png。省略时根据文件内容识别。

media_inputs[].file ｜ string ｜ 三选一 ｜ 只用于 multipart/form-data，值对应同一表单里的文件字段名，例如 ref_1。

payload ｜ JSON 文本 ｜ 仅文件上传 ｜ 表单中的完整 video.v1 请求体。文件放在同级表单字段中，按 media_inputs 数组顺序引用。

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

### 本地素材 · 参考图

使用原创建地址和本站令牌，提交本地素材时填写 version 为 video.v1。链接或 Base64 用 JSON。要上传文件时，把完整请求 JSON 序列化到表单字段 payload，再用 ref_1、ref_2 等字段传原始文件。不要手动设置表单边界。

浏览器里的 blob: 地址不能在服务器上打开。将 File 或 Blob 对象交给 FormData，或用 FileReader.readAsDataURL 读取后把结果填入 url。已有裸编码时直接填 base64。客户端请通过自己的后端保护长期令牌。

同一请求可以混用文件、Base64 和网络链接。同一文件可以在多个位置引用，保留原来的 kind、role 和数组顺序。文件字段名须唯一，使用英文字母开头，后接字母、数字、下划线或连字符，最多 64 个字符。不要把文件名或本地路径写进 url。

单次请求体上限 128 MiB，包含表单和编码开销。Base64 会增加约三分之一的体积，大文件优先用表单。常用格式为 PNG、JPEG、WebP、MP4、WebM、MP3、WAV。只有本型号支持的角色才可使用，素材数量、时长、画质和附加费用沿用本页规则。

本站自动将本地素材转存为临时 HTTPS 链接，交给模型读取。链接仅供任务取件，持有链接即可读取。任务完成或失败后会尽快清理，最长保留 24 小时。请自行保留原文件。请仅上传获授权的内容。查询任务无需重传素材。未取得任务号且受理状态不明时，请勿重复创建。

#### Python · Base64

```python
import base64, json, os
from pathlib import Path
import requests

body = json.loads(r'''{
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
      "file": "ref_1"
    }
  ]
}''')
files = {
  "ref_1": [
    "ref_1.png",
    "image/png"
  ]
}
for item in body["media_inputs"]:
    if "file" not in item:
        continue
    path, mime = files[item.pop("file")]
    encoded = base64.b64encode(Path(path).read_bytes()).decode("ascii")
    item["url"] = f"data:{mime};base64,{encoded}"
    # 也可把上一行改成 item.update(base64=encoded, mime_type=mime)

response = requests.post("https://api.yy2img.ai/v1/videos",
    headers={"Authorization": "Bearer " + os.environ["NEW_API_KEY"]},
    json=body, timeout=300)
print(response.status_code, response.text)
```

#### cURL · 上传本地文件

```bash
curl -sS https://api.yy2img.ai/v1/videos \
  -H "Authorization: Bearer $NEW_API_KEY" \
  --form-string 'payload={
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
      "file": "ref_1"
    }
  ]
}' \
  -F 'ref_1=@ref_1.png;type=image/png'
```

#### 浏览器 · 用 File 或 Blob 组装表单

```javascript
// 将 form 传给自己的后端，由后端带本站令牌提交。不要手工设置 Content-Type。
function makeVideoForm(files) {
  const form = new FormData();
  form.append("payload", JSON.stringify({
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
      "file": "ref_1"
    }
  ]
}));
  form.append("ref_1", files[0], "ref_1.png");
  return form;
}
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

## 查询当前分组的价格

GET https://api.yy2img.ai/v1/pricing?model=JL-minimax-video-h3-768p&group=%E8%A7%86%E9%A2%91%E6%A8%A1%E5%9E%8B

公开只读，无需密钥。按 pricing 选价档，价格已包含分组倍率。additional_fees 只列已开放的附加项，逐项匹配 when 条件，每项费用 = max(实际用量 − free_units, 0) × price。空数组表示没有独立附加费。

价格接口用量字段，创建任务参数以模型调用示例为准

duration_seconds　成片计费秒数

https://api.yy2img.ai/plaza/pricing.html?model=JL-minimax-video-h3-768p&group=%E8%A7%86%E9%A2%91%E6%A8%A1%E5%9E%8B

## 费用

标准 $0.055 / 秒

## 排查错误

400　核对完整模型 ID、当前协议的字段层级、画质、时长和素材链接。优先查看返回的具体原因，排查时保留请求号。

401 / 403　核对所选协议的鉴权头、本站令牌及所选分组能否调用该型号。不要将令牌放进 URL 或发送给他人。

404　核对地址与任务号。创建、查询、下载分别使用上方对应路径，下载须等待任务完成。

429 / 超时　降低并发并延迟查询。已拿到任务号时继续查询原任务，避免重复提交和扣费。