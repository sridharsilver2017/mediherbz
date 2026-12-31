<?php
/**
 * Mediherbz Web Push (VAPID) Engine
 * Sends background push notifications to subscribed admin devices even when the app/browser is closed.
 * Zero external dependencies — uses pure PHP OpenSSL (P-256 / ES256).
 */

if (!defined('ABSPATH')) {
    exit;
}

class Mediherbz_Web_Push {
    const OPT_PUBLIC_KEY         = 'mediherbz_vapid_public_key';
    const OPT_PRIVATE_PEM        = 'mediherbz_vapid_private_pem';
    const OPT_SUBSCRIPTIONS      = 'mediherbz_push_subscriptions';
    const OPT_FCM_TOKENS         = 'mediherbz_fcm_tokens';
    const OPT_FCM_SERVICE_ACC    = 'mediherbz_fcm_service_account';

    public function __construct() {
        add_action('woocommerce_new_order', array($this, 'on_new_order'), 20, 1);
    }

    /**
     * Base64URL encode helper (RFC 7515).
     */
    private static function base64url_encode($data) {
        return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
    }

    /**
     * Ensure VAPID P-256 keypair exists in wp_options and return [public_key_b64url, private_pem].
     */
    public static function get_vapid_keys() {
        $pub = get_option(self::OPT_PUBLIC_KEY, '');
        $pem = get_option(self::OPT_PRIVATE_PEM, '');

        if (!empty($pub) && !empty($pem)) {
            return array('public_key' => $pub, 'private_pem' => $pem);
        }

        if (!function_exists('openssl_pkey_new')) {
            return array('public_key' => '', 'private_pem' => '');
        }

        $res = openssl_pkey_new(array(
            'curve_name'       => 'prime256v1',
            'private_key_type' => OPENSSL_KEYTYPE_EC,
        ));
        if (!$res) {
            return array('public_key' => '', 'private_pem' => '');
        }

        $exported_pem = '';
        openssl_pkey_export($res, $exported_pem);
        $details = openssl_pkey_get_details($res);

        if (empty($exported_pem) || empty($details['ec']['x']) || empty($details['ec']['y'])) {
            return array('public_key' => '', 'private_pem' => '');
        }

        $x = str_pad($details['ec']['x'], 32, "\0", STR_PAD_LEFT);
        $y = str_pad($details['ec']['y'], 32, "\0", STR_PAD_LEFT);
        $uncompressed = "\x04" . $x . $y; // 65-byte uncompressed P-256 point
        $pub_b64 = self::base64url_encode($uncompressed);

        update_option(self::OPT_PUBLIC_KEY, $pub_b64, false);
        update_option(self::OPT_PRIVATE_PEM, $exported_pem, false);

        return array('public_key' => $pub_b64, 'private_pem' => $exported_pem);
    }

    /**
     * Save or update a push subscription for an admin browser/PWA.
     */
    public static function save_subscription($subscription) {
        if (empty($subscription['endpoint']) || !is_string($subscription['endpoint'])) {
            return false;
        }
        $endpoint = esc_url_raw($subscription['endpoint']);
        if (empty($endpoint)) {
            return false;
        }

        $subs = get_option(self::OPT_SUBSCRIPTIONS, array());
        if (!is_array($subs)) {
            $subs = array();
        }

        $hash = md5($endpoint);
        $subs[$hash] = array(
            'endpoint'   => $endpoint,
            'keys'       => isset($subscription['keys']) && is_array($subscription['keys']) ? $subscription['keys'] : array(),
            'updated_at' => time(),
        );

        // Keep at most 25 recent admin devices
        if (count($subs) > 25) {
            uasort($subs, function($a, $b) {
                return ($b['updated_at'] ?? 0) - ($a['updated_at'] ?? 0);
            });
            $subs = array_slice($subs, 0, 25, true);
        }

        update_option(self::OPT_SUBSCRIPTIONS, $subs, false);
        return true;
    }

    /**
     * Convert OpenSSL DER ECDSA signature into raw 64-byte R||S for JWT ES256.
     */
    private static function der_to_raw_ecdsa($der) {
        $pos = 0;
        if (ord($der[$pos++]) !== 0x30) return '';
        $seq_len = ord($der[$pos++]);
        if ($seq_len & 0x80) {
            $pos += ($seq_len & 0x7f);
        }

        if (ord($der[$pos++]) !== 0x02) return '';
        $r_len = ord($der[$pos++]);
        $r = substr($der, $pos, $r_len);
        $pos += $r_len;

        if (ord($der[$pos++]) !== 0x02) return '';
        $s_len = ord($der[$pos++]);
        $s = substr($der, $pos, $s_len);

        $r = str_pad(ltrim($r, "\x00"), 32, "\x00", STR_PAD_LEFT);
        $s = str_pad(ltrim($s, "\x00"), 32, "\x00", STR_PAD_LEFT);

        return substr($r, -32) . substr($s, -32);
    }

    /**
     * Build VAPID Authorization header for a given push endpoint origin.
     */
    private static function build_vapid_header($endpoint, $keys) {
        $parts = wp_parse_url($endpoint);
        if (empty($parts['scheme']) || empty($parts['host'])) {
            return '';
        }
        $aud = $parts['scheme'] . '://' . $parts['host'];

        $header = self::base64url_encode(wp_json_encode(array('typ' => 'JWT', 'alg' => 'ES256')));
        $claims = self::base64url_encode(wp_json_encode(array(
            'aud' => $aud,
            'exp' => time() + (12 * HOUR_IN_SECONDS),
            'sub' => 'mailto:care@mediherbz.com',
        )));

        $signing_input = $header . '.' . $claims;
        $der_sig = '';
        if (!openssl_sign($signing_input, $der_sig, $keys['private_pem'], OPENSSL_ALGO_SHA256)) {
            return '';
        }

        $raw_sig = self::der_to_raw_ecdsa($der_sig);
        if (strlen($raw_sig) !== 64) {
            return '';
        }

        $jwt = $signing_input . '.' . self::base64url_encode($raw_sig);
        return 'vapid t=' . $jwt . ', k=' . $keys['public_key'];
    }

    /**
     * Send a background Web Push wake-up to all subscribed admin devices.
     */
    public static function broadcast_new_order_push() {
        $keys = self::get_vapid_keys();
        if (empty($keys['public_key']) || empty($keys['private_pem'])) {
            return 0;
        }

        $subs = get_option(self::OPT_SUBSCRIPTIONS, array());
        if (empty($subs) || !is_array($subs)) {
            return 0;
        }

        $sent = 0;
        $changed = false;

        foreach ($subs as $hash => $sub) {
            if (empty($sub['endpoint'])) continue;
            $auth = self::build_vapid_header($sub['endpoint'], $keys);
            if (empty($auth)) continue;

            $response = wp_remote_post($sub['endpoint'], array(
                'timeout' => 5,
                'headers' => array(
                    'Authorization' => $auth,
                    'TTL'           => '86400',
                    'Urgency'       => 'high',
                ),
                'body' => '',
            ));

            if (is_wp_error($response)) {
                continue;
            }

            $code = wp_remote_retrieve_response_code($response);
            if ($code >= 200 && $code < 300) {
                $sent++;
            } elseif ($code === 404 || $code === 410) {
                // Subscription expired or unsubscribed
                unset($subs[$hash]);
                $changed = true;
            }
        }

        if ($changed) {
            update_option(self::OPT_SUBSCRIPTIONS, $subs, false);
        }

        return $sent;
    }

    /**
     * Save an Android FCM device token for background native push notifications.
     */
    public static function save_fcm_token($token) {
        $token = sanitize_text_field((string)$token);
        if (empty($token) || strlen($token) < 20) {
            return false;
        }
        $tokens = get_option(self::OPT_FCM_TOKENS, array());
        if (!is_array($tokens)) {
            $tokens = array();
        }
        $tokens[$token] = time();
        if (count($tokens) > 25) {
            arsort($tokens);
            $tokens = array_slice($tokens, 0, 25, true);
        }
        update_option(self::OPT_FCM_TOKENS, $tokens, false);
        return true;
    }

    /**
     * Obtain a cached Google OAuth2 access token for FCM HTTP v1 using the Firebase Service Account JSON.
     */
    private static function get_fcm_access_token($sa) {
        $cached = get_transient('mediherbz_fcm_access_token');
        if (!empty($cached)) {
            return $cached;
        }

        if (empty($sa['client_email']) || empty($sa['private_key'])) {
            return '';
        }

        $now = time();
        $header = self::base64url_encode(wp_json_encode(array('alg' => 'RS256', 'typ' => 'JWT')));
        $claims = self::base64url_encode(wp_json_encode(array(
            'iss'   => $sa['client_email'],
            'scope' => 'https://www.googleapis.com/auth/firebase.messaging',
            'aud'   => 'https://oauth2.googleapis.com/token',
            'iat'   => $now,
            'exp'   => $now + 3600,
        )));

        $signing_input = $header . '.' . $claims;
        $sig = '';
        if (!openssl_sign($signing_input, $sig, $sa['private_key'], OPENSSL_ALGO_SHA256)) {
            return '';
        }

        $jwt = $signing_input . '.' . self::base64url_encode($sig);
        $res = wp_remote_post('https://oauth2.googleapis.com/token', array(
            'timeout' => 8,
            'body'    => array(
                'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer',
                'assertion'  => $jwt,
            ),
        ));

        if (is_wp_error($res)) {
            return '';
        }
        $body = json_decode(wp_remote_retrieve_body($res), true);
        if (!empty($body['access_token'])) {
            $ttl = max(60, intval($body['expires_in'] ?? 3600) - 300);
            set_transient('mediherbz_fcm_access_token', $body['access_token'], $ttl);
            return $body['access_token'];
        }
        return '';
    }

    /**
     * Send native Android push notification via Firebase Cloud Messaging HTTP v1 API.
     */
    public static function send_fcm_v1_push($order_id = 0) {
        $raw_sa = defined('MEDIHERBZ_FCM_SERVICE_ACCOUNT')
            ? MEDIHERBZ_FCM_SERVICE_ACCOUNT
            : get_option(self::OPT_FCM_SERVICE_ACC, '');

        if (empty($raw_sa) && defined('MEDIHERBZ_CORE_PATH')) {
            $sa_file = MEDIHERBZ_CORE_PATH . 'includes/firebase-service-account.json';
            if (file_exists($sa_file)) {
                $raw_sa = file_get_contents($sa_file);
            }
        }

        $sa = is_array($raw_sa) ? $raw_sa : json_decode((string)$raw_sa, true);
        if (empty($sa['project_id'])) {
            return 0;
        }

        $tokens = get_option(self::OPT_FCM_TOKENS, array());
        if (empty($tokens) || !is_array($tokens)) {
            return 0;
        }

        $access_token = self::get_fcm_access_token($sa);
        if (empty($access_token)) {
            return 0;
        }

        $title = '🔔 New Mediherbz Order!';
        $body  = 'A customer just placed an order. Tap to open & dispatch.';
        if ($order_id && function_exists('wc_get_order')) {
            $order = wc_get_order($order_id);
            if ($order) {
                $title = '🔔 New Order #' . $order->get_order_number();
                $body  = $order->get_formatted_billing_full_name() . ' ordered ₹' . $order->get_total() . ' (' . strtoupper($order->get_payment_method()) . '). Tap to dispatch!';
            }
        }

        $url = 'https://fcm.googleapis.com/v1/projects/' . rawurlencode($sa['project_id']) . '/messages:send';
        $sent = 0;
        $changed = false;

        foreach (array_keys($tokens) as $token) {
            $res = wp_remote_post($url, array(
                'timeout' => 6,
                'headers' => array(
                    'Authorization' => 'Bearer ' . $access_token,
                    'Content-Type'  => 'application/json',
                ),
                'body' => wp_json_encode(array(
                    'message' => array(
                        'token' => $token,
                        'notification' => array(
                            'title' => $title,
                            'body'  => $body,
                        ),
                        'android' => array(
                            'priority' => 'HIGH',
                            'notification' => array(
                                'channel_id' => 'orders_channel',
                                'sound'      => 'default',
                            ),
                        ),
                        'data' => array(
                            'order_id' => (string)$order_id,
                        ),
                    ),
                )),
            ));

            if (is_wp_error($res)) continue;
            $code = wp_remote_retrieve_response_code($res);
            if ($code >= 200 && $code < 300) {
                $sent++;
            } elseif ($code === 404 || $code === 400) {
                unset($tokens[$token]);
                $changed = true;
            }
        }

        if ($changed) {
            update_option(self::OPT_FCM_TOKENS, $tokens, false);
        }

        return $sent;
    }

    /**
     * Triggered when a new WooCommerce order is created (deduplicated per order).
     */
    public function on_new_order($order_id) {
        if (!$order_id) return;
        $transient_key = 'mediherbz_push_sent_' . intval($order_id);
        if (get_transient($transient_key)) {
            return;
        }
        set_transient($transient_key, 1, 10 * MINUTE_IN_SECONDS);
        self::broadcast_new_order_push();
        self::send_fcm_v1_push($order_id);
    }
}
