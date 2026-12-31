<?php
/** Sales made outside the shop, ratings of those buyers, enquiries, and the settings of the design. */
const DIRECT_SQL = "CREATE TABLE IF NOT EXISTS direct_sales(id INTEGER PRIMARY KEY, product_id INT, day TEXT, qty INT DEFAULT 1, buyer TEXT DEFAULT '', city TEXT DEFAULT '', ref TEXT DEFAULT '', note TEXT DEFAULT '', who TEXT DEFAULT '', at TEXT);
CREATE TABLE IF NOT EXISTS direct_ratings(id INTEGER PRIMARY KEY, sale_id INT, product_id INT, stars INT, name TEXT DEFAULT '', body TEXT DEFAULT '', reply TEXT DEFAULT '', status TEXT DEFAULT 'live', at TEXT);
CREATE TABLE IF NOT EXISTS leads(id INTEGER PRIMARY KEY, kind TEXT, name TEXT, phone TEXT, city TEXT DEFAULT '', body TEXT DEFAULT '', done INT DEFAULT 0, at TEXT);
CREATE INDEX IF NOT EXISTS ds1 ON direct_sales(product_id); CREATE INDEX IF NOT EXISTS dr1 ON direct_ratings(product_id,status); CREATE INDEX IF NOT EXISTS dr2 ON direct_ratings(sale_id);";
/** Makes the tables once. Nothing that exists is changed. */
function direct_ready(): void { static $ok; if ($ok) return; $ok = true; if (conf('direct_db') === '1') return; db()->exec(DIRECT_SQL); set_conf('direct_db', '1'); }

/** What the owner can change about the design. */
function design(string $k = ''): mixed
{
    static $d; $d ??= (json_decode(conf('design'), true) ?: []) + ['min' => 1, 'split' => 1, 'estate' => 1, 'rent' => 2000, 'host' => 4000,
        'biz' => "Medical store = pharmadesk-medical-store-software\nRestaurant or cafe = auxora-restaurant\nShop, trader or factory = auxora-erp-billing-software\nSchool or coaching = auxora-school-os\nAccounts office or CA = auxora-books-accounting-software\nHR and payroll = auxora-people-hrm-software\nRemote or office team = auxoragrind-employee-time-tracking\nOnline store = auxorareach-whatsapp-marketing\nMarketing agency = auxopost-social-media-scheduler"];
    return $k === '' ? $d : $d[$k];
}
function whatsapp(): string { $n = preg_replace('/\D/', '', (string) (site('whatsapp') ?: '917385016898')); return strlen($n) === 10 ? "91$n" : $n; }
function phone_text(): string { if (site('phone') !== '') return (string) site('phone'); $n = whatsapp(); return strlen($n) === 12 && str_starts_with($n, '91') ? '+91 ' . substr($n, 2, 5) . ' ' . substr($n, 7) : "+$n"; }

/** Whatever was saved in the admin panel, the pages get complete values of the right kind. */
function safe_data(array $d): array
{
    $t = fn($v) => is_scalar($v) ? (string) $v : ''; $lines = fn($v) => is_string($v) ? preg_split('/\n+/', $v) : (is_array($v) ? $v : []);
    foreach (['about', 'video', 'words', 'seo_title', 'seo_desc', 'compat'] as $k) $d[$k] = $t($d[$k] ?? '');
    foreach (['features', 'included', 'needs', 'tech', 'install'] as $k) $d[$k] = array_values(array_filter(array_map($t, $lines($d[$k] ?? [])), fn($x) => trim($x) !== ''));
    foreach (['blocks' => ['t', 'd', 'ex', 'img'], 'panels' => ['t', 'd'], 'faq' => ['q', 'a'], 'shots' => ['img', 'cap'], 'demo_logins' => ['role', 'user', 'pass']] as $k => $f) { $o = []; foreach (is_array($d[$k] ?? null) ? $d[$k] : [] as $x) { if (!is_array($x)) continue; foreach ($f as $n) $x[$n] = $t($x[$n] ?? ''); if (trim($x[$f[0]]) !== '') $o[] = $x; } $d[$k] = $o; }
    return $d;
}

/* ---------- counts and reviews, online and direct together ---------- */
function direct_count(int $id = 0): int { return (int) ($id ? val('SELECT COALESCE(SUM(qty),0) FROM direct_sales WHERE product_id=?', [$id]) : val('SELECT COALESCE(SUM(qty),0) FROM direct_sales')); }
function sales_text(int $n): string { return $n > 0 && $n >= (int) design('min') ? number_format($n) . ($n === 1 ? ' sale' : ' sales') : ''; }
/** Newest first. Without a product: only reviews with a text, for the home page. */
function buyer_reviews(int $id = 0, int $n = 30): array
{
    $w = $id ? 'r.product_id=' . $id : "r.stars>=4 AND LENGTH(r.body)>30 AND p.status='live'";
    return rows("SELECT * FROM (SELECT r.stars,r.title,r.body,m.name who,r.at,r.reply,0 direct,p.name,p.slug FROM reviews r JOIN members m ON m.id=r.member_id JOIN products p ON p.id=r.product_id WHERE r.status='live' AND $w UNION ALL SELECT r.stars,'' title,r.body,r.name who,r.at,r.reply,1 direct,p.name,p.slug FROM direct_ratings r JOIN products p ON p.id=r.product_id WHERE r.status='live' AND $w) ORDER BY at DESC LIMIT $n");
}
function star_counts(int $id): array { return array_column(rows("SELECT stars,COUNT(*) n FROM (SELECT stars FROM reviews WHERE product_id=? AND status='live' UNION ALL SELECT stars FROM direct_ratings WHERE product_id=? AND status='live') GROUP BY 1", [$id, $id]), 'n', 'stars'); }

/* ---------- enquiries from the site ---------- */
const LEAD_TYPE = ['Apartment tower', 'Inside of a flat', 'Plots or villas', 'Office or shops', 'Something else'];
const LEAD_WANT = ['Pick a floor or plot', 'See price and availability', 'Walk through rooms', 'Change finishes', 'Send an enquiry', 'Update units from an admin'];
const LEAD_HAVE = ['CAD drawings', 'A 3D model', 'Photos or renders', 'Only an idea'];
const LEAD_EXTRA = ['Installation on my server', 'Bring in my old data', 'Changes to the software', 'Training for my staff', 'My logo and colours'];
const LEAD_SLOT = ['Morning, 10 to 1', 'Afternoon, 1 to 4', 'Evening, 4 to 7'];
function lead_post(array $f, callable $back): never
{
    try {
        if (($f['website'] ?? '') !== '') go('/'); too_many('ld:' . ip(), 8, 3600);
        $s = fn($k, $n = 100) => cut($f[$k] ?? '', $n); $l = fn($k, $ok) => implode(', ', array_intersect($ok, array_filter((array) ($f[$k] ?? []), 'is_string')));
        $kind = ['web' => '3D website', 'quote' => 'Quotation', 'demo' => 'Guided demo'][$f['kind'] ?? ''] ?? throw new Fail('Invalid request'); $name = $s('name'); $ph = $s('phone', 30);
        if ($name === '') throw new Fail('Add your name'); if (strlen(preg_replace('/\D/', '', $ph)) < 8) throw new Fail('Enter a phone number we can call');
        if ($kind === '3D website') { $r = ['Show' => $l('type', LEAD_TYPE), 'Visitors can' => $l('want', LEAD_WANT), 'We have' => $l('have', LEAD_HAVE)]; if ($r['Show'] === '') throw new Fail('Choose what you want to show'); }
        elseif ($kind === 'Quotation') { $p = []; $sum = 0; foreach (array_slice((array) ($f['soft'] ?? []), 0, 30) as $id) if ($x = row("SELECT * FROM products WHERE id=? AND status='live'", [(int) $id])) { $p[] = $x['name']; $sum += product_price($x); } if (!$p) throw new Fail('Choose at least one product'); $r = ['Software' => implode(', ', $p), 'Software total' => money($sum), 'Work' => $l('extra', LEAD_EXTRA)]; }
        else { $x = product((int) ($f['product'] ?? 0)); if (!is_day($f['day'] ?? '') || $f['day'] < today()) throw new Fail('Choose a day from today on'); $r = ['Product' => $x['name'], 'Day' => day($f['day']), 'Time' => $l('slot', LEAD_SLOT)]; }
        $r['Note'] = $s('note', 1500); $b = implode("\n", array_map(fn($k, $v) => "$k: $v", array_keys($r = array_filter($r, fn($v) => $v !== '')), $r)); attempt('ld:' . ip());
        insert('leads', ['kind' => $kind, 'name' => $name, 'phone' => $ph, 'city' => $s('city', 80), 'body' => $b, 'at' => now()]);
        $all = "$kind request\n$b\nName: $name\nPhone: $ph" . ($s('city', 80) !== '' ? "\nCity: " . $s('city', 80) : ''); send_later(site('email'), "$kind request: $name", $all, 'Open enquiries', base_url() . '/admin/direct#leads'); visit('lead', 0, $back());
        $_SESSION['ev'] = ['Lead', []]; $_SESSION['sent'] = $all; go('/sent');
    } catch (Fail $e) { flash($e->getMessage(), true); go($back()); }
}

/* ---------- admin ---------- */
const DIRECT_CAN = ['support' => ['direct', 'lead_do'], 'manager' => ['direct_sale', 'direct_bulk', 'direct_delete', 'direct_rating', 'direct_rating_do', 'design_save'], 'owner' => []];
function admin_direct_page(): never
{
    header('Content-Type: text/html; charset=utf-8'); header('Cache-Control: no-cache'); header("Content-Security-Policy: default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"); $v = @filemtime(ROOT . '/public/assets/direct.js');
    echo '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline sales and enquiries | ', h(site('name')), '</title><link rel="icon" href="/assets/icon.svg"><link rel="stylesheet" href="/assets/direct.css?v=', $v, '"></head><body><header class="top"><a href="/admin">Back to admin</a><b>', h(site('name')), '</b><a href="/" target="_blank">Open shop</a></header><main id="app"></main><div id="toast" role="status"></div><script src="/assets/direct.js?v=', $v, '"></script></body></html>'; exit;
}
function a_direct(array $b, array $u): array
{
    return ['products' => rows("SELECT p.id,p.name,p.status,(SELECT COUNT(*) FROM items i JOIN orders o ON o.id=i.order_id WHERE i.product_id=p.id AND i.kind<>'support' AND i.refunded=0 AND o.status='paid') online,(SELECT COALESCE(SUM(qty),0) FROM direct_sales d WHERE d.product_id=p.id) direct FROM products p WHERE p.status IN('live','off') ORDER BY p.sort,p.id"),
        'sales' => rows('SELECT s.*,(SELECT COUNT(*) FROM direct_ratings r WHERE r.sale_id=s.id) rated FROM direct_sales s ORDER BY s.day DESC,s.id DESC LIMIT 1000'), 'ratings' => rows('SELECT r.*,p.name product FROM direct_ratings r LEFT JOIN products p ON p.id=r.product_id ORDER BY r.id DESC LIMIT 500'),
        'leads' => rows('SELECT * FROM leads ORDER BY done,id DESC LIMIT 300'), 'design' => design(), 'role' => $u['role']];
}
function direct_row(array $b): array
{
    $p = product((int) ($b['product_id'] ?? 0)); $d = $b['day'] ?? ''; if (!is_day($d) || $d > today()) throw new Fail('Choose a date up to today'); $n = filter_var($b['qty'] ?? 0, FILTER_VALIDATE_INT); if ($n === false || $n < 1 || $n > 10000) throw new Fail('Copies must be a whole number from 1 to 10,000');
    return ['product_id' => (int) $p['id'], 'day' => $d, 'qty' => $n, 'buyer' => cut($b['buyer'] ?? '', 100), 'city' => cut($b['city'] ?? '', 80), 'ref' => cut($b['ref'] ?? '', 100), 'note' => cut($b['note'] ?? '', 300)];
}
function a_direct_sale(array $b, array $u): array
{
    $r = direct_row($b); if ($r['buyer'] === '') throw new Fail('Add the name of the buyer');
    if ($id = (int) ($b['id'] ?? 0)) { if (!val('SELECT 1 FROM direct_sales WHERE id=?', [$id])) throw new Fail('Sale not found', 404); $k = (int) val('SELECT COUNT(*) FROM direct_ratings WHERE sale_id=?', [$id]); if ($k > $r['qty']) throw new Fail("This sale has $k ratings already, so it needs at least $k copies"); atomic(function () use ($id, $r) { update('direct_sales', $id, $r); q('UPDATE direct_ratings SET product_id=? WHERE sale_id=?', [$r['product_id'], $id]); }); }
    else insert('direct_sales', $r + ['who' => $u['name'], 'at' => now()]); audit($u['name'], ($id ? 'Changed' : 'Added') . " offline sale: {$r['qty']} x product {$r['product_id']}, {$r['buyer']}"); return a_direct($b, $u);
}
/** Lines from Excel: date, product, copies, buyer, city, bill. All lines are right, or none is saved. */
function a_direct_bulk(array $b, array $u): array
{
    $P = []; foreach (rows('SELECT id,name,slug FROM products') as $p) $P[mb_strtolower(trim($p['name']))] = $P[$p['slug']] = $p['id']; $o = []; $bad = [];
    foreach (array_slice(explode("\n", str_replace("\r", '', (string) ($b['text'] ?? ''))), 0, 2000) as $i => $l) {
        if (trim($l) === '') continue; $c = array_map('trim', str_contains($l, "\t") ? explode("\t", $l) : str_getcsv($l, ',', '"', '')); $c = array_pad($c, 6, ''); if (preg_match('#^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$#', $c[0], $m)) $c[0] = sprintf('%04d-%02d-%02d', $m[3], $m[2], $m[1]); if ($i === 0 && !is_day($c[0]) && !is_numeric($c[2])) continue;
        try { $r = direct_row(['day' => $c[0], 'product_id' => $P[mb_strtolower($c[1])] ?? throw new Fail("product \"{$c[1]}\" is not known"), 'qty' => $c[2], 'buyer' => $c[3], 'city' => $c[4], 'ref' => $c[5]]); if ($r['buyer'] === '') throw new Fail('the buyer is missing'); $o[] = $r; } catch (Fail $e) { $bad[] = 'Line ' . ($i + 1) . ': ' . $e->getMessage(); }
    }
    if ($bad) throw new Fail(implode('. ', array_slice($bad, 0, 5))); if (!$o) throw new Fail('Paste at least one line'); atomic(function () use ($o, $u) { foreach ($o as $r) insert('direct_sales', $r + ['who' => $u['name'], 'at' => now()]); }); audit($u['name'], 'Added ' . count($o) . ' offline sales from a list'); return a_direct($b, $u);
}
function a_direct_delete(array $b, array $u): array { $id = (int) ($b['id'] ?? 0); $s = row('SELECT * FROM direct_sales WHERE id=?', [$id]) ?? throw new Fail('Sale not found', 404); atomic(function () use ($id) { q('DELETE FROM direct_ratings WHERE sale_id=?', [$id]); q('DELETE FROM direct_sales WHERE id=?', [$id]); }); audit($u['name'], "Deleted offline sale: {$s['qty']} x product {$s['product_id']}, {$s['buyer']}, {$s['day']}"); return a_direct($b, $u); }
function a_direct_rating(array $b, array $u): array
{
    $s = row('SELECT * FROM direct_sales WHERE id=?', [(int) ($b['sale_id'] ?? 0)]) ?? throw new Fail('Choose the sale this rating belongs to'); $n = (int) ($b['stars'] ?? 0); if ($n < 1 || $n > 5) throw new Fail('Choose 1 to 5 stars'); $w = cut($b['name'] ?? '', 100) ?: $s['buyer'];
    atomic(function () use ($s, $n, $w, $b) { if ((int) val('SELECT COUNT(*) FROM direct_ratings WHERE sale_id=?', [$s['id']]) >= (int) $s['qty']) throw new Fail('Every copy of this sale has a rating already'); insert('direct_ratings', ['sale_id' => $s['id'], 'product_id' => $s['product_id'], 'stars' => $n, 'name' => $w, 'body' => cut($b['body'] ?? '', 2000), 'at' => now()]); });
    audit($u['name'], "Added a rating of $n stars from $w"); return a_direct($b, $u);
}
function a_direct_rating_do(array $b, array $u): array { $r = row('SELECT * FROM direct_ratings WHERE id=?', [(int) ($b['id'] ?? 0)]) ?? throw new Fail('Rating not found', 404); $do = $b['do'] ?? ''; if ($do === 'delete') q('DELETE FROM direct_ratings WHERE id=?', [$r['id']]); elseif ($do === 'reply') update('direct_ratings', (int) $r['id'], ['reply' => cut($b['reply'] ?? '', 2000)]); elseif ($do === 'show') update('direct_ratings', (int) $r['id'], ['status' => $r['status'] === 'live' ? 'no' : 'live']); else throw new Fail('Invalid request'); audit($u['name'], "Rating of {$r['name']}: $do"); return a_direct($b, $u); }
function a_lead_do(array $b, array $u): array { q('UPDATE leads SET done=1-done WHERE id=?', [(int) ($b['id'] ?? 0)]); return a_direct($b, $u); }
function a_design_save(array $b, array $u): array { $n = fn($k, $a, $z) => max($a, min($z, (int) ($b[$k] ?? $a))); $d = ['min' => $n('min', 1, 100000), 'split' => (int) !empty($b['split']), 'estate' => (int) !empty($b['estate']), 'rent' => $n('rent', 0, 1000000), 'host' => $n('host', 0, 1000000), 'biz' => cut($b['biz'] ?? '', 3000)]; set_conf('design', json_encode($d, JSON_UNESCAPED_UNICODE)); audit($u['name'], 'Changed the design settings'); return ['design' => $d] + a_direct($b, $u); }

if (is_file(STORE . '/market.sqlite')) direct_ready();
