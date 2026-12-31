<?php
/** Products, cart, orders, payment, licences, visits. No HTML here. */
require_once __DIR__ . '/direct.php';

/* ---------- products ---------- */
const P_LIST = "p.id,p.slug,p.member_id,p.category_id,p.name,p.line,p.price,p.price_ext,p.sale,p.sale_until,p.cover,p.color,p.tags,p.demo_url,p.version,p.featured,p.live_at,p.updated_at,p.status,c.name cat,c.slug cat_slug,COALESCE(NULLIF(m.shop,''),'') shop,m.slug shop_slug,(SELECT COUNT(*) FROM items i JOIN orders o ON o.id=i.order_id WHERE i.product_id=p.id AND i.kind<>'support' AND i.refunded=0 AND o.status='paid')+(SELECT COALESCE(SUM(qty),0) FROM direct_sales d WHERE d.product_id=p.id) sold,(SELECT COUNT(*) FROM reviews r WHERE r.product_id=p.id AND r.status='live')+(SELECT COUNT(*) FROM direct_ratings r WHERE r.product_id=p.id AND r.status='live') reviews,(SELECT ROUND(AVG(stars),1) FROM (SELECT stars FROM reviews WHERE product_id=p.id AND status='live' UNION ALL SELECT stars FROM direct_ratings WHERE product_id=p.id AND status='live')) stars";
const P_FROM = ' FROM products p LEFT JOIN categories c ON c.id=p.category_id LEFT JOIN members m ON m.id=p.member_id ';
function product_price(array $p, string $kind = 'regular'): float { if ($kind === 'support') return (float) $p['support_price']; if ($kind === 'extended') return (float) $p['price_ext']; return on_sale($p) ? (float) $p['sale'] : (float) $p['price']; }
function on_sale(array $p): bool { return $p['sale'] > 0 && $p['sale'] < $p['price'] && ($p['sale_until'] === '' || $p['sale_until'] >= today()); }
function product(int $id): array { return row('SELECT * FROM products WHERE id=?', [$id]) ?? throw new Fail('Product not found', 404); }
function product_data(array $p): array { return safe_data((json_decode($p['data'] ?? '{}', true) ?: []) + ['about' => '', 'blocks' => [], 'features' => [], 'panels' => [], 'included' => [], 'needs' => [], 'tech' => [], 'faq' => [], 'shots' => [], 'demo_logins' => [], 'video' => '', 'install' => [], 'words' => '', 'seo_title' => '', 'seo_desc' => '', 'compat' => '']); }
/** Search, filters and order of the list pages. */
function find_products(array $f, int $page = 1, int $per = 24): array
{
    $w = ["p.status='live'"]; $a = []; $order = 'p.featured DESC, p.sort, p.live_at DESC';
    $ids = null; if (($s = trim($f['q'] ?? '')) !== '') { $ids = search_ids($s); if (!$ids) return ['rows' => [], 'total' => 0]; $w[] = 'p.id IN(' . implode(',', $ids) . ')'; $order = 'CASE p.id ' . implode(' ', array_map(fn($i, $id) => "WHEN $id THEN $i", array_keys($ids), $ids)) . ' END'; }
    if (!empty($f['cat'])) { $w[] = 'p.category_id=?'; $a[] = (int) $f['cat']; } if (!empty($f['author'])) { $w[] = 'p.member_id=?'; $a[] = (int) $f['author']; } if (!empty($f['tag'])) { $w[] = "(','||REPLACE(LOWER(p.tags),', ',',')||',') LIKE ?"; $a[] = '%,' . strtolower($f['tag']) . ',%'; }
    $now = "(CASE WHEN p.sale>0 AND p.sale<p.price AND (p.sale_until='' OR p.sale_until>='" . today() . "') THEN p.sale ELSE p.price END)";
    if (($f['min'] ?? '') !== '' && is_numeric($f['min'])) { $w[] = "$now>=CAST(? AS REAL)"; $a[] = (float) $f['min']; } if (($f['max'] ?? '') !== '' && is_numeric($f['max'])) { $w[] = "$now<=CAST(? AS REAL)"; $a[] = (float) $f['max']; } if (!empty($f['sale'])) $w[] = "$now<p.price"; if (!empty($f['demo'])) $w[] = "p.demo_url<>''"; if (!empty($f['stars'])) { $w[] = "(SELECT AVG(stars) FROM (SELECT stars FROM reviews WHERE product_id=p.id AND status='live' UNION ALL SELECT stars FROM direct_ratings WHERE product_id=p.id AND status='live'))>=CAST(? AS REAL)"; $a[] = (float) $f['stars']; }
    $order = ['new' => 'p.live_at DESC', 'low' => "$now ASC", 'high' => "$now DESC", 'sold' => 'sold DESC, p.sort', 'rated' => 'stars DESC, reviews DESC'][$f['sort'] ?? ''] ?? $order; $w = implode(' AND ', $w);
    return ['rows' => rows('SELECT ' . P_LIST . P_FROM . "WHERE $w ORDER BY $order LIMIT $per OFFSET " . (max(1, $page) - 1) * $per, $a), 'total' => (int) val('SELECT COUNT(*)' . P_FROM . "WHERE $w", $a)];
}
/** Best matches first: name and line, then tags and keywords, then the page text. Falls back to single words and small typing errors. */
function search_ids(string $s): array
{
    $t = array_values(array_filter(preg_split('/[^\p{L}\p{N}]+/u', mb_strtolower($s)), fn($x) => mb_strlen($x) > 1)); $t = array_values(array_diff($t, ['the', 'for', 'and', 'with', 'in', 'of', 'to', 'best', 'top', 'buy', 'a', 'my', 'is', 'online', 'india', 'indian', 'free', 'download', 'ka', 'ke', 'ki'])) ?: $t; if (!$t) return [];
    $q1 = fn($x) => '"' . $x . '"*'; $run = fn($m) => array_map('intval', col("SELECT rowid FROM find WHERE find MATCH ? AND rowid IN (SELECT id FROM products WHERE status='live') ORDER BY bm25(find,12,6,5,4,1) LIMIT 200", [$m]));
    $r = $run(implode(' AND ', array_map($q1, $t))); if (count($r) < 3 && count($t) > 1) $r = array_values(array_unique([...$r, ...$run(implode(' OR ', array_map($q1, $t)))]));
    if (!$r) { static $w; $w ??= array_unique(preg_split('/[^\p{L}\p{N}]+/u', mb_strtolower(implode(' ', col('SELECT name||" "||tags||" "||words FROM find'))))); foreach ($t as $x) foreach ($w as $y) if (strlen($x) > 3 && strlen($y) > 3 && levenshtein(substr($x, 0, 60), substr($y, 0, 60)) <= (strlen($x) > 6 ? 2 : 1)) { $r = $run($q1($y)); if ($r) break 2; } }
    return $r;
}
function index_product(int $id): void
{
    q('DELETE FROM find WHERE rowid=?', [$id]); $p = row('SELECT p.*, c.name cat FROM products p LEFT JOIN categories c ON c.id=p.category_id WHERE p.id=?', [$id]); if (!$p) return; $d = product_data($p);
    $words = implode(' ', col('SELECT k FROM keywords WHERE page=?', ["/item/{$p['slug']}"])) . ' ' . $d['words']; foreach (rows('SELECT slug,products FROM topics') as $t) if (in_array($p['slug'], json_decode($t['products'], true) ?: [], true)) $words .= ' ' . implode(' ', col('SELECT k FROM keywords WHERE page=?', [topic_path($t['slug'])]));
    $body = strip_tags(implode(' ', [$d['about'], ...array_map(fn($b) => ($b['t'] ?? '') . ' ' . ($b['d'] ?? ''), $d['blocks']), ...array_map('strval', $d['features'])]));
    q('INSERT INTO find(rowid,name,line,tags,words,body) VALUES(?,?,?,?,?,?)', [$id, $p['name'], $p['line'], $p['tags'] . ' ' . $p['cat'], $words, $body]);
}
function topic_path(string $slug, string $kind = ''): string { $kind = $kind ?: (string) val('SELECT kind FROM topics WHERE slug=?', [$slug]); return ($kind === 'guide' ? '/guides/' : '/software/') . $slug; }

/* ---------- cart ---------- */
function cart(): array
{
    $o = []; foreach ($_SESSION['cart'] ?? [] as $k => $kind) { [$id, $lic] = explode('-', $k . '-0'); $p = row("SELECT * FROM products WHERE id=? AND (status='live' OR ?='support')", [(int) $id, $kind]); if (!$p || ($kind === 'extended' && $p['price_ext'] <= 0) || ($kind === 'support' && $p['support_price'] <= 0)) { unset($_SESSION['cart'][$k]); continue; }
        $o[] = ['key' => $k, 'id' => (int) $p['id'], 'license' => (int) $lic, 'kind' => $kind, 'name' => $p['name'], 'slug' => $p['slug'], 'cover' => $p['cover'], 'color' => $p['color'], 'price' => product_price($p, $kind), 'full' => $kind === 'regular' ? (float) $p['price'] : product_price($p, $kind), 'author' => (int) $p['member_id'], 'ext' => (float) $p['price_ext'], 'reg' => product_price($p)]; }
    return $o;
}
function coupon(string $code, array $cart, int $member = 0): array
{
    $c = row('SELECT * FROM coupons WHERE code=? COLLATE NOCASE AND active=1', [$code]); $net = array_sum(array_column($cart, 'price'));
    if (!$c || ($c['ends_at'] !== '' && $c['ends_at'] < today()) || ($c['max_uses'] > 0 && $c['used'] >= $c['max_uses'])) throw new Fail('This coupon does not work any more');
    if ($c['min'] > $net) throw new Fail('This coupon needs an order of at least ' . money((float) $c['min'])); $on = array_filter($cart, fn($i) => $i['kind'] !== 'support' && (!$c['product_id'] || $i['id'] === (int) $c['product_id'])); if (!$on) throw new Fail('This coupon is for another product');
    if ($member && val("SELECT 1 FROM orders WHERE member_id=? AND coupon=? AND status='paid'", [$member, $c['code']])) throw new Fail('You have used this coupon already');
    $base = array_sum(array_column($on, 'price')); return ['code' => $c['code'], 'off' => round(min($base, $c['percent'] > 0 ? $base * $c['percent'] / 100 : $c['amount']), 2), 'on' => array_column($on, 'key')];
}
function totals(array $cart, string $code = '', int $member = 0): array
{
    $net = round(array_sum(array_column($cart, 'price')), 2); $off = 0; $why = ''; $on = []; if ($code !== '') try { $x = coupon($code, $cart, $member); $off = $x['off']; $code = $x['code']; $on = $x['on']; } catch (Fail $e) { $why = $e->getMessage(); $code = ''; }
    $tax = round(($net - $off) * (float) site('tax') / 100, 2); return ['net' => $net, 'off' => $off, 'tax' => $tax, 'total' => round($net - $off + $tax, 2), 'code' => $code, 'why' => $why, 'on' => $on];
}

/* ---------- payment ---------- */
function pay_conf(): array { return (json_decode(unseal(conf('pay')), true) ?: []) + ['key' => '', 'secret' => '', 'hook' => '']; }
function razorpay(string $path, ?array $post = null, ?array $pay = null): array
{
    $pay ??= pay_conf(); if ($pay['key'] === '' || $pay['secret'] === '') throw new Fail('Online payment is not set up yet');
    $c = curl_init((getenv('RAZORPAY_TEST_URL') ?: 'https://api.razorpay.com') . '/v1/' . $path); curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 25, CURLOPT_USERPWD => $pay['key'] . ':' . $pay['secret'], CURLOPT_HTTPHEADER => ['Content-Type: application/json']] + ($post !== null ? [CURLOPT_POST => true, CURLOPT_POSTFIELDS => json_encode($post)] : []));
    $r = curl_exec($c); $j = is_string($r) ? json_decode($r, true) : null; $code = (int) curl_getinfo($c, CURLINFO_HTTP_CODE);
    if ($code !== 200 || !is_array($j)) throw new Fail('Razorpay: ' . cut($j['error']['description'] ?? ($r === false ? curl_error($c) : "answer $code"), 160), 502);
    return $j;
}
function make_order(array $me, array $bill, array $cart, string $code): array
{
    if (!$cart) throw new Fail('Your cart is empty'); foreach ($cart as $i) { if ($i['author'] === (int) $me['id'] && $i['author']) throw new Fail("{$i['name']} is your own product"); if ($i['kind'] === 'support' && !val('SELECT 1 FROM licenses WHERE id=? AND member_id=? AND product_id=?', [$i['license'], $me['id'], $i['id']])) throw new Fail('This licence is not in your account'); }
    $t = totals($cart, $code, (int) $me['id']); if ($code !== '' && $t['why'] !== '') throw new Fail($t['why']); $cur = conf('currency', 'INR'); if ($t['total'] > 0 && $t['total'] < 1) throw new Fail('The smallest payment is ' . money(1));
    $no = 'AM' . date('ym') . '-' . strtoupper(bin2hex(random_bytes(4))); $rz = null; if ($t['total'] > 0) $rz = (string) razorpay('orders', ['amount' => (int) round($t['total'] * 100), 'currency' => $cur, 'receipt' => $no, 'notes' => ['order' => $no]])['id'];
    $id = atomic(function () use ($me, $bill, $cart, $t, $cur, $no, $rz) {
        $id = insert('orders', ['no' => $no, 'member_id' => $me['id'], 'net' => $t['net'], 'discount' => $t['off'], 'tax' => $t['tax'], 'total' => $t['total'], 'currency' => $cur, 'coupon' => $t['code'], 'bill' => json_encode($bill, JSON_UNESCAPED_UNICODE), 'rzp_order' => $rz, 'source' => cut($_SESSION['src'] ?? '', 60), 'campaign' => cut($_SESSION['camp'] ?? '', 80), 'track' => json_encode(['ip' => ip(), 'ua' => cut($_SERVER['HTTP_USER_AGENT'] ?? '', 300), 'fbp' => cut($_COOKIE['_fbp'] ?? '', 80), 'fbc' => cut($_COOKIE['_fbc'] ?? '', 200)]), 'at' => now()]);
        $on = array_filter($cart, fn($i) => in_array($i['key'], $t['on'], true)); $base = array_sum(array_column($on, 'price')) ?: 1;
        foreach ($cart as $i) { $paid = round($i['price'] - (in_array($i['key'], $t['on'], true) ? $t['off'] * $i['price'] / $base : 0), 2); $a = $i['author'] ? row('SELECT id,commission FROM members WHERE id=?', [$i['author']]) : null; $share = $a ? round($paid * (float) ($a['commission'] ?? site('share')) / 100, 2) : 0;
            insert('items', ['order_id' => $id, 'product_id' => $i['id'], 'kind' => $i['kind'], 'price' => $i['price'], 'paid' => $paid, 'author_id' => $a['id'] ?? 0, 'author_share' => $share, 'license_id' => $i['license']]); }
        return $id;
    });
    $o = row('SELECT * FROM orders WHERE id=?', [$id]); if ($t['total'] <= 0) $o = order_done($o); return $o;
}
/** Money is in: checks it with Razorpay first. Safe to call many times. */
function order_paid(array $o, string $payment): array
{
    if ($o['status'] !== 'new') return $o; $p = razorpay('payments/' . rawurlencode($payment));
    if (($p['order_id'] ?? '') !== $o['rzp_order'] || (int) ($p['amount'] ?? 0) !== (int) round($o['total'] * 100) || ($p['currency'] ?? '') !== $o['currency']) throw new Fail('This payment does not belong to the order');
    if (($p['status'] ?? '') === 'authorized') $p = razorpay('payments/' . rawurlencode($payment) . '/capture', ['amount' => (int) $p['amount'], 'currency' => $p['currency']]); if (($p['status'] ?? '') !== 'captured') throw new Fail('The payment is not complete yet');
    return order_done($o, $payment);
}
function new_key(): string { do { $s = ''; for ($i = 0; $i < 20; $i++) $s .= 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[random_int(0, 31)]; $k = 'AUX-' . implode('-', str_split($s, 5)); } while (val('SELECT 1 FROM licenses WHERE key=?', [$k])); return $k; }
function order_done(array $o, string $payment = ''): array
{
    $did = atomic(function () use ($o, $payment) {
        if (q("UPDATE orders SET status='paid', rzp_payment=?, paid_at=? WHERE id=? AND status='new'", [$payment, now(), $o['id']])->rowCount() !== 1) return false;
        foreach (rows('SELECT i.*, p.version FROM items i JOIN products p ON p.id=i.product_id WHERE order_id=?', [$o['id']]) as $i) {
            $months = '+' . (int) site('support_months') . ' months';
            if ($i['kind'] === 'support') { $l = row('SELECT * FROM licenses WHERE id=?', [$i['license_id']]); if ($l) update('licenses', (int) $l['id'], ['support_until' => date('Y-m-d', strtotime($months, strtotime(max($l['support_until'], today()))))]); continue; }
            $l = insert('licenses', ['key' => new_key(), 'product_id' => $i['product_id'], 'member_id' => $o['member_id'], 'item_id' => $i['id'], 'kind' => $i['kind'], 'support_until' => date('Y-m-d', strtotime($months)), 'at' => now()]); update('items', (int) $i['id'], ['license_id' => $l]); insert('license_log', ['license_id' => $l, 'what' => 'Bought', 'at' => now()]);
        }
        if ($o['coupon'] !== '') q('UPDATE coupons SET used=used+1 WHERE code=?', [$o['coupon']]); return true;
    });
    $o = row('SELECT * FROM orders WHERE id=?', [$o['id']]); if (!$did) return $o; $m = row('SELECT * FROM members WHERE id=?', [$o['member_id']]); $names = implode(', ', col('SELECT p.name FROM items i JOIN products p ON p.id=i.product_id WHERE order_id=?', [$o['id']]));
    send_later($m['email'], "Your download is ready: $names", "Hello {$m['name']},\n\nThank you. " . ($o['total'] > 0 ? 'We received ' . money((float) $o['total'], $o['currency']) . ". " : '') . "Your files, the install guide and the licence key are in your account.\n\nOrder {$o['no']}. Keep the licence key private, it works on one domain.", 'Open my purchases', base_url() . '/account');
    send_later(site('email'), 'New sale: ' . $names . ', ' . money((float) $o['total'], $o['currency']), "Order {$o['no']}\n{$m['name']}, {$m['email']}\n\nCame from: " . ($o['source'] ?: 'Direct'), 'Open the order', base_url() . '/admin#orders');
    foreach (rows('SELECT i.author_share, p.name, m.email, m.name who FROM items i JOIN products p ON p.id=i.product_id JOIN members m ON m.id=i.author_id WHERE i.order_id=? AND i.author_id>0', [$o['id']]) as $a) send_later($a['email'], "You sold {$a['name']}", "Hello {$a['who']},\n\n{$a['name']} was bought just now. Your share is " . money((float) $a['author_share'], $o['currency']) . '.', 'Open my sales', base_url() . '/author/earnings');
    visit('sale', 0, '/checkout'); $GLOBALS['purchase'][] = $o; return $o;
}
/** Tells Meta about the sale from the server, so it also counts when the browser blocks the pixel. */
function meta_purchase(array $o): void
{
    $tok = unseal(conf('capi')); $px = (string) site('pixel'); if ($tok === '' || $px === '' || TESTING && !getenv('META_TEST_URL')) return; $m = row('SELECT email,phone,name FROM members WHERE id=?', [$o['member_id']]); $t = json_decode($o['track'], true) ?: []; $sh = fn($v) => hash('sha256', strtolower(trim($v)));
    $ph = preg_replace('/\D/', '', $m['phone']); if (strlen($ph) === 10) $ph = "91$ph"; $u = array_filter(['em' => [$sh($m['email'])], 'ph' => $ph ? [$sh($ph)] : null, 'fn' => [$sh(explode(' ', $m['name'])[0])], 'client_ip_address' => $t['ip'] ?? null, 'client_user_agent' => $t['ua'] ?? null, 'fbp' => $t['fbp'] ?? null ?: null, 'fbc' => $t['fbc'] ?? null ?: null]);
    $d = ['event_name' => 'Purchase', 'event_time' => time(), 'event_id' => $o['no'], 'action_source' => 'website', 'event_source_url' => base_url() . '/checkout', 'user_data' => $u, 'custom_data' => ['currency' => $o['currency'], 'value' => (float) $o['total'], 'content_type' => 'product', 'content_ids' => col('SELECT p.slug FROM items i JOIN products p ON p.id=i.product_id WHERE order_id=?', [$o['id']])]];
    $c = curl_init((getenv('META_TEST_URL') ?: 'https://graph.facebook.com') . "/v21.0/$px/events"); curl_setopt_array($c, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => http_build_query(['data' => json_encode([$d]), 'access_token' => $tok]), CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10]); $r = curl_exec($c); if ((int) curl_getinfo($c, CURLINFO_HTTP_CODE) !== 200) error_log('Meta: ' . cut((string) $r, 200));
}
function refund_order(array $o, string $by, bool $online = true): void
{
    if ($o['status'] !== 'paid') throw new Fail('Only a paid order can be refunded'); if ($online && $o["total"] > 0) razorpay("payments/" . rawurlencode($o["rzp_payment"]) . "/refund", ['amount' => (int) round($o['total'] * 100), 'notes' => ['order' => $o['no']]]);
    atomic(function () use ($o) { update('orders', (int) $o['id'], ['status' => 'refunded']); q('UPDATE items SET refunded=1 WHERE order_id=?', [$o['id']]); q("UPDATE licenses SET status='blocked', note='Refunded' WHERE item_id IN (SELECT id FROM items WHERE order_id=? AND kind<>'support')", [$o['id']]); });
    audit($by, "Refunded order {$o['no']}"); $m = row('SELECT name,email FROM members WHERE id=?', [$o['member_id']]); send_later($m['email'], "Refund for order {$o['no']}", "Hello {$m['name']},\n\nWe have refunded " . money((float) $o['total'], $o['currency']) . ". It usually reaches your account within 5 to 7 working days. The licence key of this order does not work any more.");
}

/* ---------- licences ---------- */
function clean_domain(mixed $d): string { $d = strtolower(cut($d, 200)); $d = preg_replace('#^[a-z]+://#', '', $d); $d = preg_replace('#[/:?].*$#', '', $d); $d = preg_replace('/^www\./', '', rtrim($d, '.')); return preg_match('/^(?=.{1,190}$)[a-z0-9-]+(\.[a-z0-9-]+)*$/', $d) ? $d : ''; }
function is_local(string $d): bool { return $d === 'localhost' || (bool) preg_match('/(^127\.|^10\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\.|\.(test|localhost|local)$)/', $d); }
/** The call every sold copy makes: activate, check or release. The answer is signed. */
function license_call(array $b): array
{
    too_many('lic:' . ip(), 60, 600); $k = strtoupper(preg_replace('/\s/', '', cut($b['key'] ?? '', 60))); $l = row('SELECT l.*, p.slug, p.name, p.version latest FROM licenses l JOIN products p ON p.id=l.product_id WHERE l.key=?', [$k]); $d = clean_domain($b['domain'] ?? ''); $do = $b['do'] ?? 'check'; $ver = cut($b['version'] ?? '', 20);
    $no = function (string $why, string $state = 'no') use ($k, $d): array { attempt('lic:' . ip()); return sign_answer(['ok' => false, 'state' => $state, 'why' => $why, 'domain' => $d, 'key' => substr(hash('sha256', $k), 0, 16)]); };
    if (!$l || ($b['product'] ?? '') !== $l['slug']) return $no('This licence key is not right for this product'); if ($d === '') return $no('The domain could not be read'); if ($l['status'] !== 'active') return $no('This licence key is blocked. Write to ' . site('email'), 'blocked');
    $local = is_local($d); $log = fn($w) => insert('license_log', ['license_id' => $l['id'], 'what' => $w, 'domain' => $d, 'ip' => ip(), 'at' => now()]);
    if (!$local) {
        if ($do === 'release') { if ($l['domain'] === $d) { q("UPDATE licenses SET domain='', activated_at='' WHERE id=?", [$l['id']]); $log('Released by the installation'); } return sign_answer(['ok' => true, 'state' => 'free', 'domain' => $d, 'key' => substr(hash('sha256', $k), 0, 16)]); }
        if ($l['domain'] === '' && $do === 'activate') { if (q("UPDATE licenses SET domain=?, activated_at=? WHERE id=? AND domain=''", [$d, now(), $l['id']])->rowCount() === 1) { $log('Activated'); $l['domain'] = $d; } else $l['domain'] = (string) val('SELECT domain FROM licenses WHERE id=?', [$l['id']]); }
        if ($l['domain'] !== $d) { if ($do === 'activate') $log('Refused, it is used on ' . $l['domain']); return $no($l['domain'] === '' ? 'This key is not active on this domain' : 'This key is in use on another domain. Release it in your account on ' . site('name') . ', then try again.', 'other'); }
        update('licenses', (int) $l['id'], ['seen_at' => now()] + ($ver !== '' ? ['version' => $ver] : []));
    }
    return sign_answer(['ok' => true, 'state' => 'active', 'domain' => $d, 'product' => $l['slug'], 'kind' => $l['kind'], 'support_until' => $l['support_until'], 'latest' => $l['latest'], 'until' => time() + 14 * 86400, 'key' => substr(hash('sha256', $k), 0, 16)]);
}
function sign_answer(array $a): array { $a['at'] = time(); $j = json_encode($a, JSON_UNESCAPED_SLASHES); return ['data' => $j, 'sign' => base64_encode(sodium_crypto_sign_detached($j, sodium_crypto_sign_secretkey(sign_keys())))]; }
function release_license(array $l, bool $staff = false): void
{
    if ($l['domain'] === '') throw new Fail('This key is not in use'); if (!$staff) { $n = (int) val("SELECT COUNT(*) FROM license_log WHERE license_id=? AND what='Released by the owner' AND at>?", [$l['id'], date('Y-m-d H:i:s', strtotime('-1 year'))]); if ($n >= (int) site('moves')) throw new Fail('You have moved this key ' . $n . ' times in a year. Write to support to move it again.'); }
    q("UPDATE licenses SET domain='', activated_at='', moves=moves+1 WHERE id=?", [$l['id']]); insert('license_log', ['license_id' => $l['id'], 'what' => $staff ? 'Released by the team' : 'Released by the owner', 'domain' => $l['domain'], 'ip' => ip(), 'at' => now()]);
}

/* ---------- visits ---------- */
function is_bot(): bool { return (bool) preg_match('/bot|crawl|spider|slurp|preview|headless|facebookexternal|lighthouse|curl|python|wget|monitor/i', $_SERVER['HTTP_USER_AGENT'] ?? '') && !TESTING; }
function visitor(): string { return substr(hash_hmac('sha256', today() . '|' . ip() . '|' . ($_SERVER['HTTP_USER_AGENT'] ?? ''), app_key()), 0, 16); }
function visit(string $kind, int $product = 0, string $page = ''): void { if (is_bot()) return; insert('events', ['day' => today(), 'kind' => $kind, 'product_id' => $product, 'page' => cut($page, 120), 'source' => cut($_SESSION['src'] ?? '', 60), 'campaign' => cut($_SESSION['camp'] ?? '', 80), 'visitor' => visitor(), 'mobile' => (int) preg_match('/Mobi|Android/i', $_SERVER['HTTP_USER_AGENT'] ?? '')]); }
/** Remembers where a visitor came from the first time in this visit. A campaign link replaces it. */
function remember_source(): void
{
    $u = is_string($_GET['utm_source'] ?? null) ? strtolower(cut($_GET['utm_source'], 60)) : ''; if ($u === '' && isset($_GET['fbclid'])) $u = 'facebook'; if ($u === '' && isset($_GET['gclid'])) $u = 'google ads';
    if ($u !== '') { $_SESSION['src'] = preg_replace('/[^a-z0-9._ -]/', '', $u); $_SESSION['camp'] = cut(is_string($_GET['utm_campaign'] ?? null) ? $_GET['utm_campaign'] : '', 80); return; }
    if (isset($_SESSION['src'])) return; $r = (string) parse_url($_SERVER['HTTP_REFERER'] ?? '', PHP_URL_HOST); $me = (string) parse_url(base_url(), PHP_URL_HOST); $_SESSION['src'] = $r === '' || $r === $me || $r === explode(':', $_SERVER['HTTP_HOST'] ?? '')[0] ? '' : preg_replace('/^www\./', '', strtolower($r));
}

/* ---------- uploads ---------- */
/** Saves a picture again as WebP, so nothing hidden in the file stays, and makes a small one for lists. */
function save_image(array $f, string $name, int $max = 1600): string
{
    if (($f['error'] ?? 1) !== UPLOAD_ERR_OK || $f['size'] > 8 * 1024 * 1024) throw new Fail('Choose a picture of up to 8 MB'); return image_file($f['tmp_name'], $name, $max);
}
function image_file(string $src, string $name, int $max = 1600): string
{
    $i = @getimagesize($src); if (!$i || $i[0] * $i[1] > 40000000 || !in_array($i[2], [IMAGETYPE_PNG, IMAGETYPE_JPEG, IMAGETYPE_WEBP], true)) throw new Fail('Use a PNG, JPG or WebP picture'); $g = @imagecreatefromstring((string) file_get_contents($src)); if (!$g) throw new Fail('The picture could not be read');
    if (!is_dir(MEDIA)) mkdir(MEDIA, 0755, true); $n = substr(slugify($name), 0, 60) . '-' . substr(hash_file('sha256', $src), 0, 8);
    foreach (['' => $max, '-s' => 640] as $s => $w) { $t = $g; if ($i[0] > $w) { $t = imagescale($g, $w, -1, IMG_BICUBIC_FIXED) ?: $g; } imagepalettetotruecolor($t); imagesavealpha($t, true); if (!imagewebp($t, MEDIA . "/$n$s.webp", 82)) throw new Fail('The picture could not be saved'); }
    return $n;
}
/** Looks into an uploaded zip. Returns [ok, findings]. Uses ClamAV too when the server has it. */
function check_zip(string $file): array
{
    $z = new ZipArchive; if ($z->open($file, ZipArchive::RDONLY) !== true) return [false, [['bad', 'This is not a zip file that can be opened']]]; $o = []; $bad = 0; $size = 0; $code = 0; $doc = false; $lic = false;
    if ($z->numFiles > 60000) return [false, [['bad', 'The zip has too many files']]];
    $odd = ['/\beval\s*\(\s*(base64_decode|gzinflate|gzuncompress|str_rot13|\$_(GET|POST|REQUEST|COOKIE))/i' => 'runs hidden code', '/\b(system|exec|shell_exec|passthru|popen|proc_open)\s*\(\s*\$_(GET|POST|REQUEST|COOKIE)/i' => 'runs commands from a visitor', '/\b(assert|create_function)\s*\(\s*\$_(GET|POST|REQUEST|COOKIE)/i' => 'runs code from a visitor', '/preg_replace\s*\(\s*([\'"])([^\w\s\\\\\'"])(?:(?!\1).){0,200}\2[a-z]*e[a-z]*\1\s*,/i' => 'runs code through preg_replace', '/(FilesMan|c99shell|r57shell|b374k|WSO \d)/' => 'a known web shell', '/\$\{?["\']?(\\\\x[0-9a-f]{2}){6,}/i' => 'hides names in codes', '/(coinhive|cryptonight)/i' => 'a coin miner', '/(nulled|cracked) by/i' => 'marked as nulled'];
    for ($i = 0; $i < $z->numFiles; $i++) {
        $s = $z->statIndex($i); $n = (string) $s['name']; $size += $s['size']; if ($size > 2 * 1024 ** 3) { $o[] = ['bad', 'The unpacked files are larger than 2 GB']; $bad++; break; }
        if (str_contains($n, '..') || str_starts_with($n, '/') || str_contains($n, '\\')) { $o[] = ['bad', cut($n, 90) . ' has an unsafe path']; $bad++; continue; } if ($s['comp_size'] > 0 && $s['size'] / $s['comp_size'] > 400 && $s['size'] > 50 * 1024 ** 2) { $o[] = ['bad', cut($n, 90) . ' unpacks to an unusual size']; $bad++; continue; }
        $e = strtolower(pathinfo($n, PATHINFO_EXTENSION)); if (preg_match('/(^|\/)(readme|install|documentation|docs?|guide)/i', $n)) $doc = true; if (preg_match('/licen[cs]e/i', $n)) $lic = true;
        if (in_array($e, ['exe', 'msi', 'bat', 'cmd', 'scr', 'vbs', 'ps1', 'jar', 'com'], true)) $o[] = ['look', cut($n, 90) . ' is a program. Check why it is needed']; if (preg_match('/(^|\/)(\.env|id_rsa|.*\.pem|wp-config\.php|config\.php)$/i', $n) && $s['size'] > 0) $o[] = ['look', cut($n, 90) . ' may hold passwords']; if (preg_match('/\.(sql|sqlite|db)$/i', $n) && $s['size'] > 5 * 1024 ** 2) $o[] = ['look', cut($n, 90) . ' is a large database file'];
        if (in_array($e, ['php', 'phtml', 'php5', 'phar', 'inc', 'js', 'py', 'sh', 'html'], true) && $s['size'] < 3 * 1024 ** 2) { $code++; if (preg_match('/(^|\/)(vendor|node_modules)\//', $n) && !in_array($e, ['php', 'phtml'], true)) continue; $t = (string) $z->getFromIndex($i); foreach ($odd as $r => $why) if (preg_match($r, $t)) { $o[] = ['bad', cut($n, 90) . ': ' . $why]; $bad++; } if (count($o) > 60) break; }
    }
    $z->close(); if (!$code) $o[] = ['look', 'No source code was found']; if (!$doc) $o[] = ['look', 'No install guide was found']; if (!$lic) $o[] = ['look', 'No licence file was found'];
    if (function_exists('exec') && !str_contains((string) ini_get('disable_functions'), 'exec')) { $c = trim((string) @shell_exec('command -v clamscan 2>/dev/null')); if ($c !== '') { @exec($c . ' --no-summary ' . escapeshellarg($file) . ' 2>/dev/null', $x, $rc); if ($rc === 1) { $o[] = ['bad', 'ClamAV found: ' . cut(implode(' ', $x), 160)]; $bad++; } elseif ($rc === 0) $o[] = ['ok', 'ClamAV found nothing']; } }
    if (!$bad) array_unshift($o, ['ok', 'No harmful code pattern was found in ' . number_format($code) . ' files']); return [$bad === 0, array_slice($o, 0, 60)];
}
function add_version(int $product, string $tmp, string $ver, string $notes, bool $uploaded = true): array
{
    if (!preg_match('/^\d+(\.\d+){1,3}$/', $ver)) throw new Fail('Write the version like 1.0.0'); if (val("SELECT 1 FROM versions WHERE product_id=? AND version=? AND status<>'no'", [$product, $ver])) throw new Fail("Version $ver is there already. Use a higher number."); if (!is_dir(STORE . '/files')) mkdir(STORE . '/files', 0750, true);
    [$ok, $found] = check_zip($tmp); $f = $product . '-' . $ver . '-' . bin2hex(random_bytes(6)) . '.zip'; if (!($uploaded ? move_uploaded_file($tmp, STORE . "/files/$f") : copy($tmp, STORE . "/files/$f"))) throw new Fail('The file could not be saved');
    $id = insert('versions', ['product_id' => $product, 'version' => $ver, 'file' => $f, 'size' => filesize(STORE . "/files/$f"), 'sha' => hash_file('sha256', STORE . "/files/$f"), 'notes' => cut($notes, 6000), 'status' => $ok ? 'wait' : 'bad', 'scan' => json_encode($found, JSON_UNESCAPED_UNICODE), 'at' => now()]); return ['id' => $id, 'ok' => $ok, 'found' => $found];
}
/** Puts a version on sale and tells everyone who bought the product. */
function publish_version(int $id, string $by): void
{
    $v = row('SELECT * FROM versions WHERE id=?', [$id]) ?? throw new Fail('Version not found', 404); if ($v['status'] === 'live') return; if ($v['status'] === 'bad') throw new Fail('The check found harmful code in this file. It cannot go live.'); $p = product((int) $v['product_id']); $first = $p['version'] === '';
    q("UPDATE versions SET status='live', live_at=? WHERE id=?", [now(), $id]); if (version_compare($v['version'], $p['version'] ?: '0', '>')) update('products', (int) $p['id'], ['version' => $v['version'], 'updated_at' => now()]); audit($by, "Published {$p['name']} {$v['version']}");
    if (!$first) foreach (rows("SELECT DISTINCT m.name,m.email FROM licenses l JOIN members m ON m.id=l.member_id WHERE l.product_id=? AND l.status='active' AND m.updates=1", [$p['id']]) as $m) send_later($m['email'], "Update: {$p['name']} {$v['version']}", "Hello {$m['name']},\n\nVersion {$v['version']} of {$p['name']} is ready in your account.\n\n" . $v['notes'], 'Download the update', base_url() . '/account');
}

/* ---------- with the cron job ---------- */
function market_work(): array
{
    $o = ['mails' => flush_mail(80)];
    if (pay_conf()['key'] !== '') foreach (rows("SELECT * FROM orders WHERE status='new' AND rzp_order IS NOT NULL AND at>? AND at<?", [date('Y-m-d H:i:s', time() - 86400), date('Y-m-d H:i:s', time() - 300)]) as $x) try { foreach (razorpay('orders/' . rawurlencode($x['rzp_order']) . '/payments')['items'] ?? [] as $p) if (in_array($p['status'] ?? '', ['captured', 'authorized'], true)) { order_paid($x, (string) $p['id']); $o['found'][] = $x['no']; break; } } catch (Throwable $e) { error_log($e->getMessage()); }
    if (site('cart_mail')) foreach (rows("SELECT o.*, m.name who, m.email FROM orders o JOIN members m ON m.id=o.member_id WHERE o.status='new' AND o.reminded=0 AND m.news=1 AND o.at<? AND o.at>?", [date('Y-m-d H:i:s', time() - 7200), date('Y-m-d H:i:s', time() - 172800)]) as $x) { update('orders', (int) $x['id'], ['reminded' => 1]); if (val("SELECT 1 FROM orders WHERE member_id=? AND status='paid' AND at>?", [$x['member_id'], $x['at']])) continue; $n = implode(', ', col('SELECT p.name FROM items i JOIN products p ON p.id=i.product_id WHERE order_id=?', [$x['id']])); send_later($x['email'], "Still thinking about $n?", "Hello {$x['who']},\n\nYour order for $n was not finished. If something was unclear, answer this mail and we will help.", 'Continue', base_url() . '/cart'); $o['reminded'] = ($o['reminded'] ?? 0) + 1; }
    if (date('j') === '1' || TESTING) $o['payouts'] = make_payouts();
    q("DELETE FROM orders WHERE status='new' AND at<?", [date('Y-m-d H:i:s', time() - 60 * 86400)]); q('DELETE FROM items WHERE order_id NOT IN (SELECT id FROM orders)'); q('DELETE FROM events WHERE day<?', [date('Y-m-d', time() - 730 * 86400)]); q("DELETE FROM outbox WHERE sent_at<>'' AND sent_at<?", [date('Y-m-d H:i:s', time() - 60 * 86400)]); return $o;
}
/** Once a month: one payout for each author, from sales whose refund time is over. */
function make_payouts(): int
{
    $n = 0; $end = date('Y-m-d H:i:s', time() - (int) site('hold_days') * 86400); $per = date('Y-m');
    foreach (rows("SELECT i.author_id a, SUM(i.author_share) s FROM items i JOIN orders o ON o.id=i.order_id WHERE i.author_id>0 AND i.payout_id=0 AND i.refunded=0 AND o.status='paid' AND o.paid_at<? GROUP BY 1 HAVING s>=CAST(? AS REAL)", [$end, (float) site('min_payout')]) as $r) atomic(function () use ($r, $end, $per, &$n) { if (val('SELECT 1 FROM payouts WHERE member_id=? AND period=?', [$r['a'], $per])) return; $id = insert('payouts', ['member_id' => $r['a'], 'amount' => round($r['s'], 2), 'currency' => conf('currency', 'INR'), 'period' => $per, 'at' => now()]); q("UPDATE items SET payout_id=? WHERE author_id=? AND payout_id=0 AND refunded=0 AND order_id IN (SELECT id FROM orders WHERE status='paid' AND paid_at<?)", [$id, $r['a'], $end]); $n++; });
    return $n;
}
