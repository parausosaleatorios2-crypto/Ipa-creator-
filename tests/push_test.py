"""Confere, com uma implementação independente (python cryptography), o push que a função envia."""
import base64, json, sys
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import encode_dss_signature
from cryptography.hazmat.primitives import hashes, hmac, serialization
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

b = lambda s: base64.urlsafe_b64decode(s + '=' * (-len(s) % 4))
def h(key, data):
    x = hmac.HMAC(key, hashes.SHA256()); x.update(data); return x.finalize()
point = lambda k: k.public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)

d = json.load(sys.stdin)
ua = ec.derive_private_key(int.from_bytes(b(d['ua_private']), 'big'), ec.SECP256R1())
body = base64.b64decode(d['body'])
salt, idlen = body[:16], body[20]
as_pub, ct = body[21:21 + idlen], body[21 + idlen:]
shared = ua.exchange(ec.ECDH(), ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), as_pub))
ikm = h(h(b(d['auth']), shared), b'WebPush: info\0' + point(ua.public_key()) + as_pub + b'\x01')
prk = h(salt, ikm)
cek = h(prk, b'Content-Encoding: aes128gcm\0\x01')[:16]
nonce = h(prk, b'Content-Encoding: nonce\0\x01')[:12]
plain = AESGCM(cek).decrypt(nonce, ct, None)
assert plain.endswith(b'\x02')

token, k = d['authorization'].removeprefix('vapid t=').split(', k=')
head, claims, sig = token.split('.')
sig = b(sig)
pub = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), b(k))
pub.verify(encode_dss_signature(int.from_bytes(sig[:32], 'big'), int.from_bytes(sig[32:], 'big')), (head + '.' + claims).encode(), ec.ECDSA(hashes.SHA256()))
assert json.loads(b(claims))['aud'] == 'https://push.test'
print(plain[:-1].decode())
