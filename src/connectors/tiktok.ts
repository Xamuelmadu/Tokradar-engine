const fields = [
  "id",
  "video_description",
  "create_time",
  "region_code",
  "view_count",
  "like_count",
  "comment_count",
  "share_count",
  "hashtag_names",
  "username"
].join(",");

type Video = {
  id: string;
  video_description?: string;
  view_count?: number;
  like_count?: number;
  comment_count?: number;
  share_count?: number;
  hashtag_names?: string[];
};

function dateUTC(date: Date) {
  return date.toISOString().slice(0, 10).replace(/-/g, "");
}

export async function researchTikTok(
  keyword: string,
  region = "NG"
) {
  const token = process.env.TIKTOK_RESEARCH_TOKEN;

  if (!token) {
    throw new Error("TIKTOK_RESEARCH_TOKEN is required");
  }

  const end = new Date();
  const start = new Date(end.getTime() - 29 * 86400000);

  const response = await fetch(
    `https://open.tiktokapis.com/v2/research/video/query/?fields=${fields}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        query: {
          and: [
            {
              operation: "EQ",
              field_name: "keyword",
              field_values: [keyword]
            },
            {
              operation: "EQ",
              field_name: "region_code",
              field_values: [region]
            }
          ]
        },
        start_date: dateUTC(start),
        end_date: dateUTC(end),
        max_count: 50,
        cursor: 0
      }),
      signal: AbortSignal.timeout(30000)
    }
  );

  if (!response.ok) {
    throw new Error(`TikTok API returned HTTP ${response.status}`);
  }

  const payload = await response.json();

  if (payload.error?.code && payload.error.code !== "ok") {
    throw new Error(`TikTok API: ${payload.error.code}`);
  }

  const videos: Video[] = payload.data?.videos ?? [];

  const hashtags = new Map<string, number>();

  for (const video of videos) {
    for (const tag of video.hashtag_names ?? []) {
      hashtags.set(tag, (hashtags.get(tag) ?? 0) + 1);
    }
  }

  return {
    source: "tiktok_research_api",
    keyword,
    region,
    collectedAt: new Date().toISOString(),
    sampleSize: videos.length,
    totalViews: videos.reduce(
      (sum, v) => sum + (v.view_count ?? 0), 0
    ),
    totalLikes: videos.reduce(
      (sum, v) => sum + (v.like_count ?? 0), 0
    ),
    totalComments: videos.reduce(
      (sum, v) => sum + (v.comment_count ?? 0), 0
    ),
    totalShares: videos.reduce(
      (sum, v) => sum + (v.share_count ?? 0), 0
    ),
    topHashtags: [...hashtags.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([tag, count]) => ({ tag, count })),
    videos
  };
}