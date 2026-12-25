# Jianwei Video

## New API channel setup

1. Create a **Task Plugin** channel (type 61) and bind `sonvee_jw-video`.
2. Set the upstream Base URL to `https://transefr.api.g7zy.com` and paste your Jianwei API key into the channel key field.
3. In **Request & Response → Request Header Override**（请求与响应 → 请求头覆盖）, add the following entry and save the channel.

```json
{
  "x-api-key": "{api_key}"
}
```

Enter `{api_key}` exactly as shown. New API substitutes the selected channel key when it sends the upstream request. If the channel already has other header overrides, add `x-api-key` to the existing JSON object.

## Troubleshooting

- `401 API_KEY_REQUIRED` means Jianwei did not receive a usable API key. Check the override on the channel that handled the request.
- An upstream `403 INSUFFICIENT_BALANCE` means authentication passed and the Jianwei account needs a balance before it can create a video task.
