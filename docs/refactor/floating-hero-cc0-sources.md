# CoVie Floating Hero v2 — Source Register, Licenses & SHA256 Checksums

All 3 Hero visual subjects (`fruit-basket`, `teapot`, `camera`) in `apps/web-mercur/public/images/hero/v2/` were rendered in Blender 5.3 Cycles (`tools/render_blender.py`, 2048×2048 RGBA, neutral studio lighting, orthographic 3/4 camera) from official Poly Haven CC0 1.0 photogrammetry scans, settled physically using concave rigid-body physics, and exported via `tools/prepare_assets.py`. Raw `.blend` scenes, 2K textures, and source PNGs remain outside `apps/web-mercur/public/`.

## Source Register (Poly Haven · CC0-1.0)

| Output | Source Models (Poly Haven) | License | Download Date | Modifications |
|---|---|---|---|---|
| `fruit-basket` | `wicker_basket_01`, `food_apple_01`, `bananas`, `food_pears_asian_01`, `food_lime_01`, `lemon` | CC0 1.0 Universal | 2026-12-16 | Warmed basket albedo toward honey rattan; physically settled 9 fruits inside concave basket proxy with Blender rigid-body simulation (zero interpenetration); rendered single unified 2048px Cycles RGBA PNG |
| `teapot` | `tea_set_01` (`tea_set_01_teapot_01` + `tea_set_01_teapot_01_lid`) | CC0 1.0 Universal | 2026-12-16 | Isolated teapot & lid, rotated to matching 3/4 profile, subtle glaze contrast adjustment, rendered 2048px Cycles RGBA PNG |
| `camera` | `Camera_01` (`Camera_01` body + lens only, strap excluded) | CC0 1.0 Universal | 2026-12-16 | Removed third-party trademarks/engravings (`LEICA`, `SUMMILUX-M`, `ERNST LEITZ`, `M3`, red dot) from all 8 diffuse/normal/roughness/metallic PBR maps prior to rendering; rendered 2048px Cycles RGBA PNG |

- Poly Haven License: https://polyhaven.com/license
- CC0 1.0 Universal: https://creativecommons.org/publicdomain/zero/1.0/

## Published Production WebPs (`apps/web-mercur/public/images/hero/v2/`)

| File | Dimensions | Bytes | SHA256 |
|---|---|---|---|
| `fruit-basket-512.webp` | `512 × 512` | `48,392` (47.3 KiB) | `532ccc0815731da49f79849e476f70e1b59cd6a873f7174e48e982ff74b549ca` |
| `fruit-basket-1024.webp` | `1024 × 1024` | `126,368` (123.4 KiB) | `62cbcf9f6ec2757d5d44a2896165a9b7ca409b8ea1719717abd27dc5eba16993` |
| `teapot-384.webp` | `384 × 384` | `15,352` (15.0 KiB) | `af6737dedba951b32c43841ff29332be6ad883c03adefad7b9b79104eb6e6384` |
| `teapot-768.webp` | `768 × 768` | `33,340` (32.6 KiB) | `c76a0bb4add80954281b41affa61f72ed177022d47ff06aa3b0b9b951733e3ef` |
| `camera-384.webp` | `384 × 384` | `33,886` (33.1 KiB) | `b65dd801cbfdf5b8484119fda071068d91e3f158406e4226c6988fba7b24df7b` |
| `camera-768.webp` | `768 × 768` | `90,364` (88.2 KiB) | `82217fd946efbbf6d324bf01635b18e5e1f2d2e5842fcb28f5eae33e3b9ad285` |

- **Small variant total (1× / Mobile):** `97,630 bytes` (**95.3 KiB**)
- **Large variant total (2× HiDPI Desktop):** `250,072 bytes` (**244.2 KiB**, PASS vs `327,680 bytes` / 320 KiB budget)
