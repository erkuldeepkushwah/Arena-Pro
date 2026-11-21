# Arena Pro Cricket API Worker

The Worker exposes `GET /api/cricket` to the Arena Pro frontend and keeps the CricketData key server-side.

## Configure the API key

In Cloudflare, open the `arena-pro-cricket-api` Worker, then **Settings → Variables and Secrets → Add → Secret**:

- Variable name: `CRICKETDATA_API_KEY`
- Value: the API key from your CricketData account

Do not put this key into Vite variables, browser code, or the Git repository.

The Worker requests CricketData's `cricScore` endpoint, which includes current live matches, upcoming fixtures (about 7 days), and recent results (about 7 days). Responses are cached at the edge for 15 minutes to reduce use of the free API quota.

## Frontend

The React component calls:

`https://arena-pro-cricket-api.kuldeepjasyatra.workers.dev/api/cricket`

The response is filtered to matches whose team list includes India.
