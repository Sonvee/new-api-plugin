# dd 视频 API

从提交创意、上传参考素材到查询任务与下载成片。

来源：https://transefr.api.g7zy.com/docs/videos

抓取日期：2026-12-25

## 准备密钥与模型权限

在 API 密钥模块创建或选择一条绑定视频分组的有效密钥，分组需允许视频生成及所选模型，并具有可用额度。所有下列接口都使用同一条密钥的 Authorization: Bearer YOUR_API_KEY，不使用网站登录令牌。

**查询当前密钥可用模型**

```bash
curl 'https://transefr.api.g7zy.com/v1/models' -H 'Authorization: Bearer YOUR_API_KEY'
```

**异步任务，不是聊天接口**

视频使用 /v1/videos，不使用 /responses 或 /chat/completions，不返回聊天过程或 SSE。提交成功返回任务 ID，随后轮询；一次 HTTP 202 不代表已经出片。任务接受后由服务器执行，关闭页面、刷新或切换页面均不会取消。使用原密钥和原任务 ID 查询进度，不要重复提交。

- [管理 API 密钥](https://transefr.api.g7zy.com/keys)
- [打开画布创作](https://transefr.api.g7zy.com/canvas)

## 模型参数与价格（实时）

下表直接读取本站实时数据：在售模型、成片分辨率、可选时长、各类参考素材的数量与时长上限，以及按条、按秒价格（公开价，您的专属价以 /v1/models 返回为准）。模型上新、下架或调整参数后这里会立即更新。

实时目录：https://transefr.api.g7zy.com/api/v1/public/video-prices?all=1

抓取时公开目录中的视频模型及分辨率如下。密钥实际可用的模型和分辨率以 `GET /v1/models` 为准。

| 模型 ID | 分辨率 |
| --- | --- |
| jw-happywan | 480p、720p、1080p |
| seedance_v2.6 | 720p、1080p、2k、4k |
| seedance_v2.5 | 720p、1080p、2k、4k |
| seedance_v2.5_full | 720p、1080p、2k、4k |
| seedance_v2.0_fast | 720p |

## 模型目录与价格（一个密钥用全部模型）

任意一条视频密钥都能调用本站全部在售视频模型，不需要为每个模型单独开分组或密钥。GET /v1/models 返回这条密钥可下单的全部视频模型，以及这条密钥实际支付的价格（price，人民币，已含分组倍率和您的专属价）；新模型上线后会自动出现在这里，下架的模型会自动消失。建议程序定时读取这个接口，按返回的 id、时长、素材上限和价格自动适配，无需跟着我们改代码。

**GET /v1/models 返回示例**

```json
{
  "object": "list",
  "data": [
    {
      "id": "fh-magi2",
      "display_name": "Magi 2 FH",
      "resolution": "1080p",
      "min_seconds": 4, "max_seconds": 30, "default_seconds": 5,
      "supported_seconds": [4, 5, 6, "...", 30],
      "reference_limits": { "images": 9, "videos": 3, "audios": 3, "total_media": 15, "video_seconds": 30, "audio_seconds": 30 },
      "price": { "per_video": 2.5, "per_second": null, "currency": "CNY" },
      "price_change": { "per_video": 3, "per_second": null, "effective_at": "2026-12-01T12:00:00+08:00" }
    }
  ]
}
```

字段说明：display_name 为展示名称；resolution 为成片分辨率；min_seconds/max_seconds/supported_seconds 为可选时长；reference_limits 为参考素材上限；price.per_video 为按条价（billing_mode=per_video），price.per_second 为按秒价（默认计费方式），为 null 表示该模型不支持这种计费方式。price_change 仅在已安排调价时出现：effective_at 起按其中价格计费，之前已受理的任务按受理时的价格结算。

**Python：读取目录并带价格上限下单**

```python
import requests

BASE = "https://transefr.api.g7zy.com/v1"
HEADERS = {"Authorization": "Bearer YOUR_API_KEY"}

# 1) Read the catalog: every video model this key can order, with its price.
models = requests.get(f"{BASE}/models", headers=HEADERS, timeout=30).json()["data"]
for m in models:
    price = m["price"]
    print(m["id"], m["display_name"], m["resolution"], price["per_video"], price["per_second"])
    if m.get("price_change"):
        print("  price changes at", m["price_change"]["effective_at"], "->", m["price_change"])

# 2) Order with a price cap: refused (and not charged) if the price is higher.
pick = next(m for m in models if m["price"]["per_video"] is not None)
task = requests.post(f"{BASE}/videos", headers={**HEADERS, "Idempotency-Key": "order-0001"}, json={
    "model": pick["id"], "prompt": "A cinematic sunrise over the ocean",
    "seconds": pick["default_seconds"], "ratio": "16:9",
    "billing_mode": "per_video", "max_cost": pick["price"]["per_video"],
}, timeout=60).json()
print(task)
```

## 价格上限 max_cost

提交任务时可传 max_cost（人民币，JSON 数字）。按当前价格计算的本单费用（按条为单价，按秒为单价×秒数）高于 max_cost 时，请求返回 400 VIDEO_MAX_COST_EXCEEDED，消息中写明当前价格，本次不受理、不扣费。不传或传 0 表示不限制。转售或批量调用时建议始终携带，确保价格调整不会让您在不知情的情况下多付费用。

**超过上限时的返回**

```json
{"error":{"type":"invalid_request_error","code":"VIDEO_MAX_COST_EXCEEDED","message":"当前价格 2.7 元，高于本次请求设置的 max_cost 2.5 元；本次未受理、未扣费"}}
```

**调价规则**

调价会提前在 /v1/models 的 price_change、首页价目和站内公告中预告生效时间；已受理的任务始终按受理时的价格结算。请求不存在或已下架的模型时返回 404 VIDEO_MODEL_NOT_FOUND。

## 1. 提交视频任务

**POST /v1/videos · cURL (bash)**

```bash
curl 'https://transefr.api.g7zy.com/v1/videos' \
  -H 'Authorization: Bearer YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: YOUR_UNIQUE_REQUEST_ID' \
  -d '{"model":"seedance_v2.5","prompt":"A cinematic sunrise over the ocean","seconds":30,"ratio":"16:9","files":[]}'
```

- **model / prompt** model 必填。在售模型以 GET /v1/models 的返回或上方「模型参数与价格（实时）」表为准，新模型上线后会自动出现，无需改代码；带 _full 后缀的是满参通道，对视频、音频参考识别更好。prompt 为非空创意描述，最多 45000 个 Unicode 字符（按码点计数，中文不按字节折算）。
- **seconds / ratio** seconds 接受整数，每个模型的可选范围和默认值见实时表（即 /v1/models 的 min_seconds、max_seconds、default_seconds），省略时使用该模型的默认值；null、字符串、小数和越界值均拒绝，并在错误信息中写明该模型支持的秒数。ratio 可选 auto（默认）、1:1、3:4、4:3、9:16、16:9、21:9；未传 ratio 时也接受 aspect_ratio（如 16:9）或 size（如 1280x720，按最接近的支持比例换算），无法识别时返回 VIDEO_REQUEST_INVALID。三者都不传即为 auto，由上游参考素材构图决定横竖，可能与预期不同，需要固定横竖屏时请明确传入。
- **resolution** 可选，成片分辨率，取值 720p、1080p、2k 或 4k，省略时用该模型的默认值。每个模型可选的分辨率见上方实时表或 /v1/models 的 resolutions，各分辨率单独计价（/v1/models 的 prices 按分辨率列出）；选了未开放的分辨率会返回 400 VIDEO_RESOLUTION_UNSUPPORTED 并写明该模型可选的分辨率。任务查询结果的 resolution 为该单实际下单的分辨率。
- **files** 可选参考素材数组。每项使用直传返回的 {"file_id":"..."} 或公网链接 {"url":"https://..."}。没有参考素材时传 [] 或省略。
- **billing_mode** 可选，计费方式：per_second（按秒，默认）或 per_video（按条，一条固定价，与时长无关）。能用哪种方式、单价多少由密钥所属分组决定：分组只开通了按条的模型（例如部分分组的 2.0 只按条）必须传 billing_mode=per_video，按秒提交会返回 400 VIDEO_BILLING_MODE_UNSUPPORTED；分组没有开通按条的模型传 per_video 同样返回该错误。按条时 estimated_cost 与 actual_cost 都是一条的价格，不按成片时长多退少补。其他值返回 VIDEO_BILLING_MODE_INVALID。
- **Idempotency-Key** 必填，长度 8–128。每个新任务生成一个唯一值；同一次提交的网络重试必须使用原值和完全相同请求内容。相同值换内容返回 409，换新值则可能创建并计费另一条任务。

**HTTP 202 响应示例（演示数据）**

```json
{
  "id": "vid_example",
  "status": "processing",
  "model": "seedance_v2.5",
  "seconds": 30,
  "requested_seconds": 30,
  "estimated_cost": 6,
  "created_at": "2026-09-20T00:00:00Z"
}
```

## 参考图片、视频、音频和文本

- **各模型的数量上限（实时）** 每个模型可上传的图片、视频、音频数量，三者合计上限，以及所有参考视频、所有参考音频的总时长上限，见上方「模型参数与价格（实时）」表或 /v1/models 的 reference_limits，以实时数据为准。超出上限的请求返回 400，错误信息会写明该模型的具体上限。音频列标注“需配图或视频”的模型，参考音频必须搭配至少一张图片或一段视频。参考时长与生成时长分别计算。
- **单文件大小与格式** 图片小于30MB，视频最多200MB，MP3/WAV音频最多15MB（MB=1000000字节）；音视频每段至少2秒。图片按内容识别，PNG/JPEG/WebP直接使用，GIF/BMP/TIFF取首帧，AVIF/HEIC需可用解码器；转换后仍需小于30MB，最多3600万像素。视频支持MP4/MOV及可解析的M4V/WebM/MKV/AVI。JSON方式可直接传公网素材链接url，由服务器下载，见下方“用URL传参考素材”。
- **文本：最多4份** UTF-8 TXT/MD每份最多16KiB；不支持PDF/Word。文本、文件名包装和提示词合计仍需在45000 个 Unicode 字符以内；文本不计入媒体数量。

**请勿在生成请求中附带文件**

视频生成请求只引用已上传素材或公网 URL。先通过 /v1/videos/uploads 直传，再用返回的 file_id 或 reference_url 创建任务；不要提交 Base64、Data URL 或 multipart 文件。遇到 VIDEO_INLINE_UPLOAD_DISABLED 或 VIDEO_INLINE_UPLOAD_TOO_LARGE 时，请改用直传或公网链接。

**直传参考素材**

先 POST /v1/videos/uploads，传 {"files":[{"name":"角色.png"},{"name":"运镜.mp4"}]}，每次最多54个上传槽，模型实际媒体上限见 GET /v1/models。按返回的 method、headers 向 upload_url PUT 原始文件，上传凭证有效1小时，无需再带 Key；文件由本站上传服务接收。成功 HTTP 200 JSON 返回 file_id，图片、视频、音频还返回 reference_url 和 reference_expires_at。原生 POST /v1/videos 使用 files:[{"file_id":"..."}] 或 files:[{"url":"REFERENCE_URL"}]。素材仅可由申请用户使用，链接首次完成后2小时到期；同内容重传不续期，不同内容返回409，过期新引用返回410。接单后保存任务副本，上传到期不影响排队任务及同体幂等重放。TXT/MD 只返回原生 file_id。申请、上传及读取不预扣生成费用；素材可读不代表审核通过或生成成功。

**直传参考素材 · cURL (bash)**

```bash
curl 'https://transefr.api.g7zy.com/v1/videos/uploads' -H 'Authorization: Bearer YOUR_API_KEY' -H 'Content-Type: application/json' \
  -d '{"files":[{"name":"actor.png"}]}'
# Replace UPLOAD_URL with files[0].upload_url and use the returned headers.
curl -X PUT 'UPLOAD_URL' -H 'Content-Type: application/octet-stream' --data-binary @actor.png
# Replace FILE_ID with the file_id from the PUT response.
curl 'https://transefr.api.g7zy.com/v1/videos' -H 'Authorization: Bearer YOUR_API_KEY' -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: YOUR_UNIQUE_REQUEST_ID' \
  -d '{"model":"seedance_v2.5","prompt":"参考@图片1的人物","seconds":10,"ratio":"16:9","files":[{"file_id":"FILE_ID"}]}'
```

**直传参考素材 · Python**

```python
import requests

api = "https://transefr.api.g7zy.com/v1/videos"
auth = {"Authorization": "Bearer YOUR_API_KEY"}
allocation = requests.post(api + "/uploads", headers=auth,
                           json={"files": [{"name": "actor.png"}]}, timeout=30)
allocation.raise_for_status()
slot = allocation.json()["files"][0]
with open("actor.png", "rb") as image:
    upload = requests.request(slot["method"], slot["upload_url"],
                              headers=slot["headers"], data=image, timeout=300)
upload.raise_for_status()
task = requests.post(api, timeout=60,
    headers={**auth, "Idempotency-Key": "YOUR_UNIQUE_REQUEST_ID"},
    json={"model": "seedance_v2.5", "prompt": "Use the character in @图片1",
          "seconds": 10, "files": [{"file_id": upload.json()["file_id"]}]})
task.raise_for_status()
print(task.json()["id"])
```

**火山兼容接口引用直传素材**

在独立域名 aibridge.ai.onedaysaas.com 的 POST /api/v3/contents/generations/tasks 中，把上传返回的 reference_url 放入 content[].image_url.url，role 为 reference_image；视频和音频分别使用 video_url/reference_video、audio_url/reference_audio。多图按 content 顺序提交，保留自己的 Idempotency-Key。upload_url 只用于 PUT，不能用作参考素材；reference_url 可免 Key GET/HEAD，音视频支持 Range，请妥善保管签名链接。

**用URL传参考素材**

POST /v1/videos 的 files（或 images）每项可用 {"url":"https://..."}。普通外部 URL 会交给上游读取，请提供无需登录、可直接返回文件的公网 HTTP(S) 地址，并保证排队及上游拉取时仍有效。本站上传返回的 reference_url 会在接单时校验签名、归属、期限并保存任务素材副本；后续生成不依赖该短期链接。两种 URL 可混用，顺序保持不变，大小、数量和时长仍按模型 reference_limits 验证。

**URL参考素材 · cURL (bash)**

```bash
curl 'https://transefr.api.g7zy.com/v1/videos' \
  -H 'Authorization: Bearer YOUR_API_KEY' \
  -H 'Content-Type: application/json' \
  -H 'Idempotency-Key: video-url-001' \
  -d '{"model":"seedance_v2.5","prompt":"参考@图片1的人物和@视频1的运镜，黄昏街道慢慢推进","seconds":10,"ratio":"16:9","files":[{"url":"https://cdn.example.com/actor.png"},{"name":"camera.mp4","url":"https://cdn.example.com/ref/camera.mp4?sign=abc"}]}'
```

## 2. 查询状态与历史

**GET /v1/videos/:id**

```bash
curl 'https://transefr.api.g7zy.com/v1/videos/vid_example' -H 'Authorization: Bearer YOUR_API_KEY'
```

建议每 4 秒查询一次。processing 表示排队、生成、保存或结算中，completed 表示成片已保存并完成结算，可下载。失败时返回 error_code（错误码）和 error_message（具体原因，例如“输入内容未通过审核”“参考视频不足 2 秒”“图片无法解码”），请按原因修改后再提交；失败任务的预扣费用会全额退回（提交时的参数错误见下方“错误”一节）。created_at 为提交时间，不是开始执行时间。requested_seconds 是请求秒数，seconds 在完成后为真实成片时长四舍五入后的整数秒；estimated_cost 是预扣金额，actual_cost 是结算金额，未结算时可省略。旧任务可能没有新增费用字段。下方费用仅演示按¥0.20/秒计价的结果，实际价格以密钥为准。

**任务时限与客户端等待**

任务结果以上游最终状态为准；本站从建单时间 created_at 起设置 24 小时兜底时限，包含排队时间。超过该时限仍未结束的任务会超时失败并退回预扣，最终状态以查询结果为准。客户端 HTTP 超时、停止轮询或关闭页面不会取消已接受的任务；请保留任务 ID，稍后继续查询，勿重复提交。

**取消仍在排队的任务**

仅当任务仍在排队或素材准备阶段时可以取消。调用 POST /v1/videos/{task_id}/cancel，成功返回 status=cancelled，预扣会原子退回。任务一旦开始分配账号、上传素材或提交生成，接口返回 HTTP 409 VIDEO_CANCEL_NOT_ALLOWED；上游已提交的生成不会被强行停止。响应中的 cancellable=true 表示当前可尝试取消，但任务可能在请求并发期间开始执行，最终以接口响应为准。

**取消任务 · cURL (bash)**

```bash
curl -X POST 'https://transefr.api.g7zy.com/v1/videos/vid_example/cancel' \
  -H 'Authorization: Bearer YOUR_API_KEY'
```

查询返回HTTP 503时不能仅凭这一响应认定生成失败，可通过GET /v1/videos查看原任务是否已标记failed；否则继续查询或联系管理员。

**完成响应示例（演示数据）**

```json
{
  "id": "vid_example",
  "status": "completed",
  "model": "seedance_v2.5",
  "seconds": 15,
  "requested_seconds": 30,
  "estimated_cost": 6,
  "actual_cost": 3,
  "created_at": "2026-09-20T00:00:00Z",
  "content_url": "https://dl1.g7zy.com/v/<signed-token>"
}
```

**最近 30 条任务：GET /v1/videos**

```bash
curl 'https://transefr.api.g7zy.com/v1/videos' -H 'Authorization: Bearer YOUR_API_KEY'
```

列表返回 {"data":[任务对象]}。任务按原用户、原 API 密钥及当前绑定分组校验权限；换密钥或改分组后可能无法访问旧任务。关闭页面后仍可使用原任务ID继续查询和下载。

## 3. 下载与网页预览

**下载请使用 content_url，并开启跟随跳转**

任务 completed 后，查询结果里的 content_url 是本次下载的完整地址（https 开头，指向就近的下载节点），直接 GET 即可，无需携带密钥，在成片保留期内有效；地址过期后重新查询任务即可拿到新地址。这是推荐方式，下载走专用节点，速度更快。仍可调用 GET /v1/videos/{id}/content（需 Bearer 密钥）作兼容，但该接口可能返回 HTTP 302 跳转到下载节点，客户端必须开启跟随跳转（curl 加 -L，Python httpx 设置 follow_redirects=True，requests 默认已开启），否则只会拿到 302 而下载失败。

**也可直接用 download_url**

completed 任务的查询结果还会返回 download_url：这是成片存储服务自己的签名下载链接，可直接下载、无需跟随跳转，有效期约 10 分钟，过期后重新查询任务即可拿到新的。content_url 长期固定，每次访问都会跳转到最新的下载链接，适合保存或稍后下载。

**成片只保留 3 小时，请在 3 小时内下载**

任务完成（status=completed）后，成片在本站保留 3 小时，期间可以重复下载、断点续传；超过 3 小时会被自动清理，之后下载返回 HTTP 410（VIDEO_CONTENT_EXPIRED），无法再取回，也不会重新生成或退款。请在完成后尽快下载并保存到自己的存储，不要依赖本站长期存放。

**用 content_url 下载 · cURL (bash)**

```bash
# CONTENT_URL 取自 GET /v1/videos/vid_example 返回的 content_url
curl --fail -L "$CONTENT_URL" --output result.mp4
```

**查询并下载 · Python httpx**

```python
import httpx

headers = {'Authorization': 'Bearer YOUR_API_KEY'}
with httpx.Client(follow_redirects=True, timeout=600) as client:
    job = client.get('https://transefr.api.g7zy.com/v1/videos/vid_example', headers=headers).json()
    assert job['status'] == 'completed'
    # content_url 是完整下载地址，不需要也不要带上密钥
    with client.stream('GET', job['content_url']) as r:
        r.raise_for_status()
        with open('result.mp4', 'wb') as f:
            for chunk in r.iter_bytes(1024 * 1024):
                f.write(chunk)
```

**兼容方式：GET /v1/videos/:id/content（必须跟随跳转）**

```bash
curl --fail -L 'https://transefr.api.g7zy.com/v1/videos/vid_example/content' \
  -H 'Authorization: Bearer YOUR_API_KEY' \
  --output result.mp4
```

下载成功返回 HTTP 200 video/mp4，支持 Range 断点续传（返回 206）；大文件建议流式写盘并设置足够长的超时（如 10 分钟），中断后用 Range 续传，不要从头反复重下。content_url 只能下载本任务的成片，不要把 API 密钥放进任何 URL。网页预览应通过受保护的请求获取 Blob，再生成临时 Object URL，使用后释放。

**生成成功不等于下载永远可用**

下载失败不应重新提交生成。先查询原任务拿到新的 content_url 再下载。成片只保留 3 小时，过期后下载返回 HTTP 410（VIDEO_CONTENT_EXPIRED），请在 3 小时内下载并保存到自己的存储。持续失败请向管理员提供任务 ID 和发生时间。

## 完整 Python 调用示例

Python 3 标准库即可运行。先在运行环境设置 JIANWEI_API_KEY；脚本提交一次，打印任务 ID，再轮询和下载。终端中断后请用打印的 ID 查询，不要直接重跑脚本创建新任务。需要参考素材时，在提交前按上方示例填入 files。

**video.py**

```python
import json
import os
import time
import uuid
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

BASE = "https://transefr.api.g7zy.com/v1"
KEY = os.environ["JIANWEI_API_KEY"]
headers = {"Authorization": "Bearer " + KEY}
payload = {"model": "seedance_v2.5", "prompt": "A cinematic sunrise over the ocean",
           "seconds": 30, "ratio": "16:9", "files": []}
request_id = str(uuid.uuid4())
print("Idempotency-Key:", request_id, flush=True)
request = Request(BASE + "/videos", data=json.dumps(payload).encode("utf-8"),
                  headers={**headers, "Content-Type": "application/json",
                           "Idempotency-Key": request_id}, method="POST")
with urlopen(request, timeout=120) as response:
    job = json.load(response)
task_id = job["id"]
print("Task:", task_id, flush=True)

# This is the viewer's wait budget, NOT the server execution deadline.
# Queue time and settlement can outlast this budget; keep the task ID.
deadline = time.monotonic() + 30 * 60
while time.monotonic() < deadline:
    try:
        with urlopen(Request(BASE + "/videos/" + task_id, headers=headers), timeout=60) as response:
            job = json.load(response)
    except HTTPError as error:
        if error.code != 429 and error.code < 500:
            raise RuntimeError(f"Status query HTTP {error.code}; keep task ID {task_id}") from None
        # A temporary read error and a failed generation share a generic error.
        # Inspect owned history; never create another task automatically.
        try:
            with urlopen(Request(BASE + "/videos", headers=headers), timeout=60) as response:
                history = json.load(response).get("data", [])
            original = next((item for item in history if item["id"] == task_id), None)
            if original and original["status"] == "failed":
                raise RuntimeError(original.get("error_message", "视频生成失败") + "; task=" + task_id)
        except (URLError, TimeoutError):
            pass
        time.sleep(4)
        continue
    except (URLError, TimeoutError):
        time.sleep(4)
        continue
    if job["status"] == "failed":
        raise RuntimeError(job.get("error_message", "视频生成失败") + " (" + job.get("error_code", "") + "); task=" + task_id)
    if job["status"] == "completed":
        break
    time.sleep(4)
else:
    raise TimeoutError("Viewer stopped waiting. Keep task ID " + task_id + "; query later, do not resubmit.")

target = Path("result.mp4")
partial = Path("result.mp4.part")
# content_url is the full download address (no API key needed).
# The video is kept for 3 hours after completion: download it promptly.
# urllib follows redirects by default.
with urlopen(Request(job["content_url"]), timeout=600) as response:
    if not response.headers.get("Content-Type", "").startswith("video/"):
        raise RuntimeError("Unexpected download content type")
    with partial.open("wb") as output:
        while chunk := response.read(1024 * 1024):
            output.write(chunk)
partial.replace(target)
print("Saved:", target)
```

## 错误、重试与计费

**生成失败示例（查询任务时返回）**

```json
{
  "id": "vid_xxx",
  "status": "failed",
  "error_code": "VIDEO_INPUT_POLICY_REJECTED",
  "error_message": "输入内容未通过审核，请修改提示词或参考素材后重试"
}
```

请求本身有误时返回HTTP 400及具体code和message，修正后再提交，不要原样重试。常见code：VIDEO_DURATION_INVALID（时长不合法）、VIDEO_REQUEST_INVALID（模型/提示词/比例）、VIDEO_REQUEST_BODY_INVALID（JSON无效或超过34MiB）、VIDEO_ATTACHMENT_COUNT_EXCEEDED（素材数量超限）、VIDEO_REFERENCE_VIDEO_LIMIT / VIDEO_REFERENCE_AUDIO_LIMIT（参考视频/音频个数或合计时长超限）、VIDEO_REFERENCE_MEDIA_SECONDS_LIMIT（该模型的参考视频与音频时长相加超限，如 seedance_v2.6_flash 合计不超过30秒）、VIDEO_REFERENCE_TOO_SHORT（音视频不足2秒）、VIDEO_REFERENCE_TOO_LARGE（单文件过大）、VIDEO_REFERENCE_URL_INVALID / VIDEO_REFERENCE_DOWNLOAD_FAILED / VIDEO_REFERENCE_DOWNLOAD_TIMEOUT（URL素材不合规、下载失败或超时）、VIDEO_REFERENCE_FIELD_UNSUPPORTED（素材放在了不支持的字段，如 input_reference、image_url；请改放 images 或 files）、VIDEO_REFERENCE_ITEM_EMPTY（images/files 某项既没有 url 也没有 data）。

**请求错误示例（HTTP 400）**

```json
{
  "error": {
    "type": "invalid_request_error",
    "code": "VIDEO_REFERENCE_VIDEO_LIMIT",
    "message": "Reference videos exceed the limit (seedance_v2.5: up to 10 videos, 30 seconds in total; seedance_v2.0_std: 3 videos, 15 seconds)"
  }
}
```

发生错误时保留HTTP状态码、任务ID（如已取得）和发生时间，供联系管理员排查；不要发送API密钥。

**不要重复创建同一任务**

提交网络重试保持相同Idempotency-Key和请求内容；已经取得任务ID后只查询原任务。下载失败只重试原content接口，不重新生成。停止轮询不会取消已接受的任务。

**计费规则**

按秒计费（默认）：提交时按所选秒数及密钥适用价格预扣一次（estimated_cost），requested_seconds记录请求秒数。完成后读取真实视频时长，四舍五入成整数秒：10.4秒按10秒、10.5秒按11秒计费；不以提示词或请求秒数代替成片测量。实际费用actual_cost多退少补，补扣可使钱包变为负余额，已接受的任务仍正常完成和交付；余额不足时不能新建任务。失败退回预扣。同一任务只计费一次，查询和下载不会重复收取生成费用。任务ID是查询和对账依据，具体单价/倍率以提交时密钥价格为准，订阅额度沿用对应订阅规则。按条计费（billing_mode=per_video）：提交时按一条的价格预扣，成功出片后按同一价格结算，不按时长多退少补，失败同样退回预扣。
