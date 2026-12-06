# Capillary Flow Porometer — Practical Instrument Notes

> **Scope note:** The core porometry workflow and equations are hardware-agnostic. These optional reference notes apply to Quantachrome Porometer 3G series (`3G Micro`, `3G Macro`, `3Gz`, `3Gzh`; `3GWin`) systems.

## 1. Model Capabilities (Using Fluorinated Wetting Fluid, SF = 0.64)

| Model | Pressure Range | Max Inlet | Flow Sensor(s) | Min Pore (SF 0.64) |
| :--- | :--- | :--- | :--- | :--- |
| **3G Micro** | 0.006 – 6.94 bar | 8.0 bar | 0 – 100 L/min | ~0.092 µm |
| **3G Macro** | 0.0010 – 6.94 bar | 8.0 bar | 0 – 200 L/min | ~0.092 µm |
| **3Gz** | 0.0012 – 17.0 bar | 17.0 bar (2nd port ≤ 17.2) | 0 – 100 L/min (opt. 10 mL/min+) | ~0.038 µm |
| **3Gzh** | 0.0012 – 35.0 bar | 35.5 bar (550 / 280 psig) | Dual: 10 & 200 L/min | ~0.013–0.018 µm |

- Flow meters maintain specified accuracy (`1.0% FS`, `0.25%` repeatability) over a `100:1` turndown ratio (`1–100 L/min` on a `100 L/min` sensor). Pick a smaller holder if flow saturates, or a larger holder if flow is `< 1% FS`.

## 2. Standard Holders, Effective Area & O-Rings
Because standard elastomer O-rings have a `2.5 mm` cross-section, **effective active diameter = nominal holder diameter − 5 mm**:

| Holder | Active Ø / Area | Part Number | O-Ring P/N |
| :--- | :--- | :--- | :--- |
| **18 mm (9 mm deep)** | 13 mm / 1.33 cm² | `01150-10033-18-8` / `04150-10033-18-9` | `51000-20001400` |
| **25 mm (4 mm deep)** | 20 mm / 3.14 cm² | `01150-10033-25-4` | `51000-25002000` |
| **25 mm Thick (≤ 15 mm)** | 20 mm / 3.14 cm² | `01150-10033-25-9` | `51000-25002000` |
| **37 mm (4 mm deep)** | 32 mm / 8.04 cm² | `01150-10033-37-4` | `51000-20003300` |
| **47 mm (4 mm deep)** | 42 mm / 13.85 cm² | `01150-10033-47-4` | `51000-20004300` |
| **Universal 10–50 mm** | Varies (inserts `04150-10066` & `04150-10031`) | `01150-10033-U` | `50 mm`: `51000-20004600` |
| **In-Plane Compression** | 25 mm | `01150-10037-C` | Dwg `150-10037-C Rev 7` |
| **External Manifold / Liquid Kit** | Custom / Hollow Fiber / Liquid | `01150-10036` / `01150-10035` | `51000-114` (bot), `51000-108` (top) |

- **Support Screen Orientation:** Standard support plate must be installed with the **large holes (polished or black-lined side) facing UPWARD** toward the sample.
- **Maintenance & Safety:** Lubricate stainless steel retaining-ring threads with anti-seize (`91150`). Swing coalescer drain tube over a petri dish. **NEVER** unscrew the sample holder or disconnect hoses while pressurized.
- **Serial & Reference Kits:** RS232 at `9600 baud, 8 data bits, 1 stop bit, No Parity, No Handshaking`. Weekly validation kits: `0.3 µm` (`06500-3150-0.3`), `1.0 µm` (`06500-3150-1.0`), `10.0 µm` (`06500-3150-10.0`). Files: `*.por` (pore size), `*.prm` (permeability), `*.lps` (liquid-liquid).
