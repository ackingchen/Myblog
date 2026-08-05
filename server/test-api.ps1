# 后端接口冒烟测试：跑一遍主要端点，检查状态码与关键字段。
#
# 注意：限流计数是进程内内存态，10 分钟内重复跑会把留言配额（5 条/10 分钟）用光，
# 后面的留言用例就会拿到 429 而不是预期的 400。要重复跑请先重启 API。
$ErrorActionPreference = 'Continue'
$BASE = if ($env:API_BASE) { $env:API_BASE } else { "http://localhost:8090/api" }
$script:fails = 0

function Check($cond, $label, $extra = "") {
  if ($cond) { Write-Host "  ok   $label $extra" -ForegroundColor Green }
  else { Write-Host " FAIL  $label $extra" -ForegroundColor Red; $script:fails++ }
}
function Api($method, $path, $body = $null, $token = $null) {
  $h = @{}
  if ($token) { $h["Authorization"] = "Bearer $token" }
  $p = @{ Uri = "$BASE$path"; Method = $method; Headers = $h; TimeoutSec = 20 }
  if ($body -ne $null) { $p.Body = ($body | ConvertTo-Json -Depth 6); $p.ContentType = "application/json; charset=utf-8" }
  try { return @{ ok = $true; data = (Invoke-RestMethod @p); status = 200 } }
  catch {
    $code = 0
    if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
    return @{ ok = $false; status = $code; err = $_.Exception.Message }
  }
}

Write-Host "`n— 公开接口 —"
$r = Api GET "/health";        Check $r.ok "GET /health"
$r = Api GET "/posts";         Check ($r.ok -and $r.data.total -ge 1) "GET /posts" "共 $($r.data.total) 篇"
$slug = $r.data.items[0].slug
Check ($null -ne $slug) "拿到 slug" $slug
$r = Api GET "/posts/$([uri]::EscapeDataString($slug))"
Check ($r.ok -and $r.data.post.content.Length -gt 0) "GET /posts/:slug 含正文"
Check ($r.data.post.readingTime -ge 1) "阅读时长已计算" "$($r.data.post.readingTime) 分钟"
$r = Api GET "/tags";          Check ($r.ok -and $r.data.tags.Count -gt 0) "GET /tags" "$($r.data.tags.Count) 个标签"
$r = Api GET "/archive";       Check $r.ok "GET /archive"
$r = Api GET "/stats";         Check ($r.ok -and $r.data.posts -ge 1) "GET /stats"
$r = Api GET "/moments";       Check ($r.ok -and $r.data.total -ge 1) "GET /moments" "$($r.data.total) 条"
$r = Api GET "/collection";    Check ($r.ok -and $r.data.items.Count -ge 1) "GET /collection" "$($r.data.items.Count) 条"
Check ($r.data.stats.total -ge 1) "  收藏统计" "平均 $($r.data.stats.avgRating) 分"
$r = Api GET "/links";         Check ($r.ok -and $r.data.Count -ge 1) "GET /links"
$r = Api GET "/tracks";        Check ($r.ok -and $r.data.Count -ge 1) "GET /tracks" "$($r.data.Count) 首"
$r = Api GET "/settings";      Check ($r.ok -and $r.data.site_title) "GET /settings" $r.data.site_title
$r = Api GET "/posts/random";  Check ($r.ok -and $r.data.slug) "GET /posts/random"

Write-Host "`n— 搜索 —"
$r = Api GET "/posts?q=$([uri]::EscapeDataString('液态玻璃'))"
Check $r.ok "搜索「液态玻璃」" "mode=$($r.data.mode) 命中 $($r.data.total)"
$r = Api GET "/posts?q=$([uri]::EscapeDataString('MySQL'))"
Check ($r.ok -and $r.data.total -ge 1) "搜索「MySQL」" "mode=$($r.data.mode) 命中 $($r.data.total)"
Check ($r.data.items[0].snippet.Length -gt 0) "  返回上下文片段"
$r = Api GET "/posts?q=%25%25%25"
Check $r.ok "搜索纯通配符不报错" "命中 $($r.data.total)"

Write-Host "`n— 鉴权 —"
$r = Api GET "/admin/posts";   Check ($r.status -eq 401) "未登录访问后台 → 401" $r.status
$r = Api POST "/auth/login" @{ username = "admin"; password = "wrong" }
Check ($r.status -eq 401) "错误密码 → 401" $r.status
$r = Api POST "/auth/login" @{ username = "admin"; password = "admin123" }
Check ($r.ok -and $r.data.token) "登录成功拿到 token"
$TOKEN = $r.data.token
Check ($null -eq $r.data.user.password) "响应里不含密码字段"
$r = Api GET "/admin/me" $null $TOKEN
Check ($r.ok -and $r.data.username -eq "admin") "GET /admin/me"

Write-Host "`n— 文章增删改 —"
$r = Api POST "/admin/posts" @{ title = "接口测试文章"; content = "# 标题`n`n正文一段中文内容。"; category = "测试"; tags = @("冒烟", "测试"); status = "published" } $TOKEN
Check ($r.ok -and $r.data.id) "创建文章" "id=$($r.data.id) slug=$($r.data.slug)"
$postId = $r.data.id
Check ($r.data.wordCount -gt 0) "  自动统计字数" $r.data.wordCount
Check ($r.data.excerpt.Length -gt 0) "  自动生成摘要"
$r = Api PUT "/admin/posts/$postId" @{ title = "接口测试文章（改）"; content = "改过的正文"; category = "测试"; tags = @("冒烟"); status = "draft" } $TOKEN
Check ($r.ok -and $r.data.status -eq "draft") "更新文章并转草稿"
$r = Api GET "/posts/$([uri]::EscapeDataString($r.data.slug))"
Check ($r.status -eq 404) "草稿对未登录用户不可见 → 404" $r.status

Write-Host "`n— 评论与楼中楼 —"
$r = Api POST "/posts/$([uri]::EscapeDataString($slug))/comments" @{ author = "路人甲"; content = "顶层评论" }
Check $r.ok "发表评论"
$cid = $r.data.id
$r = Api POST "/posts/$([uri]::EscapeDataString($slug))/comments" @{ author = "路人乙"; content = "这是回复"; parentId = $cid }
Check $r.ok "发表回复"
$r = Api GET "/posts/$([uri]::EscapeDataString($slug))/comments"
Check ($r.ok -and $r.data.Count -ge 1) "评论列表"
$withReply = $r.data | Where-Object { $_.replies -and $_.replies.Count -gt 0 }
Check ($null -ne $withReply) "  回复挂在顶层评论下"
$r = Api POST "/posts/$([uri]::EscapeDataString($slug))/comments" @{ author = ""; content = "" }
Check ($r.status -eq 400) "空评论被拒绝" $r.status

Write-Host "`n— 表情反应 —"
$r = Api POST "/posts/$([uri]::EscapeDataString($slug))/react" @{ kind = "🔥" }
Check ($r.ok -and $r.data."🔥" -ge 1) "点表情"
$r = Api POST "/posts/$([uri]::EscapeDataString($slug))/react" @{ kind = "<script>" }
Check ($r.status -eq 400) "非法表情被拒绝" $r.status

Write-Host "`n— 模块增删 —"
$r = Api POST "/admin/moments" @{ content = "接口测试说说"; mood = "🎉" } $TOKEN
Check $r.ok "发说说"; $mid = $r.data.id
$r = Api POST "/admin/collection" @{ kind = "anime"; title = "测试番"; status = "watching"; rating = 999 } $TOKEN
Check ($r.ok -and $r.data.rating -eq 10) "添加收藏（评分越界被夹到 10）" $r.data.rating
$colId = $r.data.id
$r = Api POST "/admin/links" @{ name = "坏链接"; url = "javascript:alert(1)" } $TOKEN
Check ($r.status -eq 400) "非 http 友链被拒" $r.status
$r = Api POST "/admin/links" @{ name = "好链接"; url = "https://example.com" } $TOKEN
Check $r.ok "添加友链"; $lid = $r.data.id
$r = Api POST "/admin/tracks" @{ title = "测试曲"; src = "javascript:alert(1)" } $TOKEN
Check ($r.status -eq 400) "非法音频地址被拒" $r.status
$r = Api POST "/admin/tracks" @{ title = "测试曲"; artist = "某人"; src = "https://example.com/a.mp3" } $TOKEN
Check $r.ok "添加曲目"; $tid = $r.data.id

Write-Host "`n— 图片地址白名单 —"
foreach ($bad in @("javascript:alert(1)", "data:text/html,<script>alert(1)</script>", "//evil.example/x.png")) {
  $r = Api PUT "/admin/settings" @{ site_banner = $bad } $TOKEN
  Check ($r.ok -and [string]::IsNullOrEmpty($r.data.site_banner)) "拒收 $($bad.Substring(0, [Math]::Min(22, $bad.Length)))"
}
$r = Api PUT "/admin/settings" @{ site_banner = "/uploads/ok.png" } $TOKEN
Check ($r.ok -and $r.data.site_banner -eq "/uploads/ok.png") "接受站内路径"

Write-Host "`n— 外部 API —"
$r = Api GET "/external/hitokoto"
Check ($r.ok -and $r.data.hitokoto) "一言" "「$($r.data.hitokoto)」"
$r = Api GET "/external/bangumi?q=$([uri]::EscapeDataString('孤独摇滚'))&kind=anime"
Check ($r.ok -and $r.data.items.Count -ge 1) "Bangumi 搜索" "$($r.data.items.Count) 条：$($r.data.items[0].title)"
Check ($r.data.items[0].cover -like "http*") "  返回封面地址"

Write-Host "`n— 数据台与控制台 —"
$r = Api GET "/admin/dashboard" $null $TOKEN
Check ($r.ok -and $r.data.series.Count -eq 14) "数据台 14 天序列"
Check ($r.data.hourly.Count -eq 24) "  24 小时分布"
$r = Api GET "/admin/console" $null $TOKEN
Check ($r.ok -and $r.data.database.tables.Count -gt 0) "控制台（本机）" "$($r.data.database.tables.Count) 张表"
try {
  $h = @{ Authorization = "Bearer $TOKEN"; "X-Forwarded-For" = "203.0.113.9" }
  Invoke-RestMethod -Uri "$BASE/admin/console" -Headers $h -TimeoutSec 10 | Out-Null
  Check $false "带 XFF 的请求应被挡下"
} catch {
  Check ([int]$_.Exception.Response.StatusCode -eq 404) "带 XFF 的请求 → 404" ([int]$_.Exception.Response.StatusCode)
}

Write-Host "`n— 清理 —"
$r = Api DELETE "/admin/posts/$postId" $null $TOKEN;          Check $r.ok "删除文章"
$r = Api DELETE "/admin/moments/$mid" $null $TOKEN;        Check $r.ok "删除说说"
$r = Api DELETE "/admin/collection/$colId" $null $TOKEN;   Check $r.ok "删除收藏"
$r = Api DELETE "/admin/links/$lid" $null $TOKEN;          Check $r.ok "删除友链"
$r = Api DELETE "/admin/tracks/$tid" $null $TOKEN;         Check $r.ok "删除曲目"

if ($script:fails -eq 0) { Write-Host "`n✓ 全部通过`n" -ForegroundColor Green; exit 0 }
else { Write-Host "`n✗ $script:fails 项未通过`n" -ForegroundColor Red; exit 1 }
