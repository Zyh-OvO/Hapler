# Hapler

English | [简体中文](./README.zh.md)

[![License](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-4.9%2B-3178C6.svg)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933.svg)](https://nodejs.org/)
[![OpenHarmony](https://img.shields.io/badge/OpenHarmony-5.0%20%7C%205.1-0A59F7.svg)](https://www.openharmony.cn/)

**Hapler** is a static Ark Bytecode (`.abc`) lifter for OpenHarmony / HarmonyOS applications. Built on top of **ArkAnalyzer**, Hapler lifts compiled Panda / Ark Bytecode from `.hap` or `.hsp` packages into ArkAnalyzer's high-level **ArkIR (`Scene`)** representation through a structured multi-stage pipeline (`abc-dumper` → ABC IR → MIR → ArkIR).

By bridging binary `.abc` artifacts to ArkIR, Hapler enables bytecode-level static analysis—such as type inference, control-flow and call-graph construction, pointer analysis, IR inspection, and TypeScript-like decompilation—even when application source code is unavailable.

---

## Table of Contents

- [Key Features](#key-features)
- [Architecture & Lifting Pipeline](#architecture--lifting-pipeline)
- [Prerequisites & Installation](#prerequisites--installation)
  - [Repository Setup](#repository-setup)
  - [`abc-dumper` Binaries & Building from Source](#abc-dumper-binaries--building-from-source)
- [Quick Start](#quick-start)
  - [1. Extract `.abc` from a `.hap` / `.hsp` Package](#1-extract-abc-from-a-hap--hsp-package)
  - [2. Disassemble `.abc` with `abc-dumper`](#2-disassemble-abc-with-abc-dumper)
  - [3. Lift to an ArkAnalyzer `Scene`](#3-lift-to-an-arkanalyzer-scene)
- [Advanced Usage](#advanced-usage)
  - [Stage-by-Stage & Asynchronous Lifting](#stage-by-stage--asynchronous-lifting)
  - [Batched Lifting for Large Applications](#batched-lifting-for-large-applications)
  - [Configuring OpenHarmony / HMS SDKs](#configuring-openharmony--hms-sdks)
  - [Runtime & Debug Options (`HaplerConfigs`)](#runtime--debug-options-haplerconfigs)
  - [Visualizing & Exporting IR](#visualizing--exporting-ir)
- [Project Structure](#project-structure)
- [Acknowledgments](#acknowledgments)
- [License](#license)

---

## Key Features

- **Multi-Stage Bytecode Lifting**: Cleanly separates raw bytecode ingestion (**ABC IR**), SSA-style middle-level reconstruction (**MIR**), and **ArkIR (`Scene`)** lowering.
- **High-Level Semantics Recovery**: Reconstructs classes, constructors, static/instance fields and methods, lexical closures, `async`/`await` patterns, `for...in` / `for...of` loops, array spread, object operations, exception traps, and simplified branch conditions from low-level register bytecode.
- **Native ArkAnalyzer Integration**: Outputs standard ArkAnalyzer `Scene` objects (`ArkFile`, `ArkClass`, `ArkMethod`, `Cfg`, and ArkIR statements), directly unlocking `scene.inferTypes()`, `ScenePrinter` (IR / DOT / TypeScript / JSON), Call Graph, and Pointer Analysis.
- **Scalable for Real-World Apps**: Supports asynchronous I/O (`AbcBuilder.buildAsync`), batched module-level lifting (`MirBuilder.iter` + `ArkBuilder.fromModule`), and optional library skipping (`HaplerConfigs.SKIP_LIB_FILE`).
- **Prebuilt Bytecode Dumpers & Patches**: Ships prebuilt `abc-dumper` binaries for Linux and Windows targeting OpenHarmony 5.0.0 and 5.1.0, along with source patches for custom builds.

---

## Architecture & Lifting Pipeline

```mermaid
flowchart LR
    HAP["HAP / HSP Package\n(.abc Bytecode)"] --> DUMPER["abc-dumper\n(Modified ark_disasm)"]
    DUMPER --> JSON["Structured JSON\ncodes/ + opcode/records/literal"]
    JSON --> ABC["Stage 1: AbcBuilder\n(ABC IR & CFG)"]
    ABC --> MIR["Stage 2: MirBuilder\n(MIR & Recovery Passes)"]
    MIR --> ARK["Stage 3: ArkBuilder\n(ArkIR / Scene)"]
    ARK --> DOWNSTREAM["ArkAnalyzer Ecosystem\nType Inference, IR / DOT / TS Dump, CG, PTA"]
```

| Stage | Entry Point | Core Responsibilities |
| :--- | :--- | :--- |
| **Stage 0: Bytecode Dumping** | `bin/hapler/abc-dumper-*` | Disassembles `.abc` files into structured JSON files (`codes/*.json`, `*_opcode.json`, `*_records.json`, `*_literal.json`) preserving records, literal/module arrays, instructions, flags, and try-catch metadata. |
| **Stage 1: ABC IR** | `AbcBuilder` (`src/hapler/builder/abc/`) | Parses dumped JSON (`OpcodeParser`, `RecordParser`, `CodeParser`), builds function CFGs (`BuildCfg`), removes unreachable blocks (`DeadBlocks`), merges sequential blocks (`MergeBlocks`), and initializes lexical environments (`InitLex`). |
| **Stage 2: MIR & Recovery Passes** | `MirBuilder` (`src/hapler/builder/mir/`, `src/hapler/pass/mir/`) | Lifts register-based ABC IR into def-use MIR and runs structured recovery passes: reaching definitions (`ReachDefWL`), phi elimination (`PhiEliminationOneCopy`), lexical/context recovery (`RemoveGlobalThis`, `RemoveContext`, `EnvNaming`), class & field recovery (`ClassDefine`, `ClassPasses`/`FieldInfer`, `ClassStatic`, `SuperReturnThis`), language construct recovery (`ArraySpread`, `ObjectOperation`, `AsyncMatching`, `ProcessForIn`, `ProcessForOf`, `ProcessCreateIterResult`), and CFG/condition simplification (`BoolElimination`, `FindAllConds`, `ReverseCond`, `SimplifyCond`, block & trap cleanup). |
| **Stage 3: ArkIR / `Scene`** | `ArkBuilder` (`src/hapler/builder/arkir/`) | Lowers `MirProj` into ArkAnalyzer's `Scene` (`ArkFile` with `Language.ABC`, `ArkClass`, `ArkMethod`, `Cfg`, ArkIR statements) and resolves SDK references via `SdkMap`. |
| **Visualization & Export** | `AbcDotBuilder`, `MirDotBuilder`, `ScenePrinter` | Visualizes ABC/MIR/ArkIR CFGs as Graphviz DOT files, and exports ArkIR, JSON, or TypeScript-like source code. |

---

## Prerequisites & Installation

### Repository Setup

- **Node.js** `>= 18` (tested on Node.js 20) and **npm**
- **Git** (required by the `prebuild` script on first build)

Clone the repository, install dependencies, and compile TypeScript:

```bash
git clone <repository-url>
cd Hapler
npm install
npm run build
```

> [!NOTE]
> `npm run build` automatically runs `prebuild` (`script/npmInstall.js`), which fetches and installs the OpenHarmony-patched `ohos-typescript` package (`4.9.5-r4-OpenHarmony-6.0-Release`) from Gitee if it is not already present in `node_modules/`. Ensure network access is available on the first build.

### `abc-dumper` Binaries & Building from Source

Prebuilt `abc-dumper` binaries are included under [`bin/hapler/`](./bin/hapler/):

| Platform | OpenHarmony 5.0.0 | OpenHarmony 5.1.0 |
| :--- | :--- | :--- |
| **Linux (x64)** | `bin/hapler/abc-dumper-linux-5.0.0` | `bin/hapler/abc-dumper-linux-5.1.0` |
| **Windows (x64)** | `bin/hapler/abc-dumper-windows-5.0.0.exe` | `bin/hapler/abc-dumper-windows-5.1.0.exe` |

On Linux, make sure the binary has execute permission before running:

```bash
chmod +x bin/hapler/abc-dumper-linux-5.1.0
```

**Building from source (e.g., for macOS or other OpenHarmony versions):**
`abc-dumper` is patched on top of OpenHarmony's `arkcompiler_runtime_core` (`ark_disasm`). Refer to [`bin/BUILD.md`](./bin/BUILD.md) for the build steps and apply the corresponding patch from [`tests/resources/hapler/`](./tests/resources/hapler/):

- `tests/resources/hapler/abc_dumper_5.0.0.patch`
- `tests/resources/hapler/abc_dumper_5.1.0.patch`

---

## Quick Start

### 1. Extract `.abc` from a `.hap` / `.hsp` Package

An OpenHarmony `.hap` or `.hsp` package is a ZIP archive whose compiled ArkTS bytecode is typically located at `ets/modules.abc`:

```bash
unzip app.hap -d workdir/app_extracted
# Bytecode path: workdir/app_extracted/ets/modules.abc
```

### 2. Disassemble `.abc` with `abc-dumper`

Run `abc-dumper` with the `.abc` file and an output directory whose basename matches the `.abc` stem (e.g., `modules` for `modules.abc`):

```bash
# Linux (choose 5.0.0 or 5.1.0 matching the target app's bytecode version)
./bin/hapler/abc-dumper-linux-5.1.0 \
    workdir/app_extracted/ets/modules.abc \
    workdir/dump/modules

# Windows
.\bin\hapler\abc-dumper-windows-5.1.0.exe `
    workdir\app_extracted\ets\modules.abc `
    workdir\dump\modules
```

By default (compact mode), `abc-dumper` produces the following layout in `workdir/dump/modules/`:

```text
workdir/dump/modules/
├── codes/
│   └── <package>.json
├── modules_compact_literal.json
├── modules_compact_opcode.json
└── modules_compact_records.json
```

**Common `abc-dumper` CLI Options:**

| Flag | Description |
| :--- | :--- |
| *(default)* | Emits compact JSON files (`*_compact_*.json`) required by `Hapler.from()`. |
| `--detail` | Emits pretty-printed `*_detail_*.json` files with extra human-readable instruction strings (`opstr`, `toString`) for debugging. |
| `--verbose` | Also writes the disassembled text representation to `<output_dir>/panda.pa` (in 5.1.0; always emitted in 5.0.0). |
| `--quiet` / `--skip-string-literals` | Passed through to the underlying `ark_disasm` disassembler. |
| `--help` / `--version` | Prints usage information or Ark bytecode version metadata. |

### 3. Lift to an ArkAnalyzer `Scene`

Use the convenience entry point `Hapler.from(tgtDir, name, config?, options?)` to lift the dumped directory directly into an ArkAnalyzer `Scene`, run type inference, and export ArkIR / DOT / TypeScript:

```ts
import { Hapler } from './src/hapler/Hapler';
import { SceneConfig, Sdk } from './src/Config';
import { ScenePrinter } from './src/save/PrinterBuilder';
import Logger, { LOG_LEVEL } from './src/utils/logger';

Logger.configure('out/hapler.log', LOG_LEVEL.ERROR, LOG_LEVEL.ERROR);

// Optional: attach OpenHarmony / HMS SDK declarations for more accurate type inference
const sdks: Sdk[] = [
    {
        name: 'ohos',
        path: '/path/to/openharmony/sdk/ets',
        moduleName: '',
    },
];

const sceneConfig = new SceneConfig();
sceneConfig.buildConfig('MyApp', '', sdks);

// Reads workdir/dump/modules/{codes, modules_compact_{opcode,records,literal}.json}
const scene = Hapler.from('workdir/dump', 'modules', sceneConfig);

// Run ArkAnalyzer type inference on the lifted Scene
scene.inferTypes();

// Inspect lifted files, classes, and methods
console.log(`Lifted ${scene.getFiles().length} ArkFiles`);

// Export lifted ArkIR, Graphviz DOT CFGs, or TypeScript-like output
const printer = new ScenePrinter(scene, 'out/modules', {
    noMethodBody: false,
    pureTs: true,
});
printer.dumpToIR();
printer.dumpToDot();
printer.dumpToTs();
```

Run the script with `ts-node`:

```bash
npx ts-node lift.ts
```

---

## Advanced Usage

### Stage-by-Stage & Asynchronous Lifting

For finer control over intermediate representations (ABC IR and MIR) or faster I/O via `AbcBuilder.buildAsync`:

```ts
import path from 'path';
import { AbcBuilder } from './src/hapler/builder/abc/AbcBuilder';
import { MirBuilder } from './src/hapler/builder/mir/MirBuilder';
import { ArkBuilder } from './src/hapler/builder/arkir/ArkBuilder';
import { SceneConfig } from './src/Config';

async function liftStaged(dumpDir: string) {
    const name = path.basename(dumpDir);
    const opcodePath = path.join(dumpDir, `${name}_compact_opcode.json`);
    const codesPath = path.join(dumpDir, 'codes');
    const recordsPath = path.join(dumpDir, `${name}_compact_records.json`);
    const literalPath = path.join(dumpDir, `${name}_compact_literal.json`);

    // Stage 1: Build ABC IR (async file loading)
    const abcBuilder = new AbcBuilder();
    const abcProj = await abcBuilder.buildAsync(opcodePath, codesPath, recordsPath, literalPath);

    // Stage 2: Lift to MIR and run recovery passes
    const mirBuilder = new MirBuilder(abcProj);
    const mirProj = mirBuilder.build();

    // Stage 3: Lower MIR to ArkAnalyzer Scene
    const sceneConfig = new SceneConfig();
    sceneConfig.buildConfig(name, '', []);
    const arkBuilder = new ArkBuilder(sceneConfig);
    const scene = arkBuilder.fromProject(mirProj);
    scene.inferTypes();

    return { abcProj, mirProj, scene };
}
```

### Batched Lifting for Large Applications

Large production `.hap` files can contain thousands of modules. To bound peak memory usage, iterate over modules in slices using `MirBuilder.iter` and lower each batch incrementally with `ArkBuilder.fromModule`:

```ts
import { AbcBuilder } from './src/hapler/builder/abc/AbcBuilder';
import { MirBuilder } from './src/hapler/builder/mir/MirBuilder';
import { ArkBuilder } from './src/hapler/builder/arkir/ArkBuilder';
import { SceneConfig } from './src/Config';

const abcProj = new AbcBuilder().build(opcodePath, codesPath, recordsPath, literalPath);
const totalModules = abcProj.modules.size;
const batchSize = 50;

const sceneConfig = new SceneConfig();
sceneConfig.buildConfig('LargeApp', '', sdks);

for (let start = 0; start < totalModules; start += batchSize) {
    const end = Math.min(start + batchSize, totalModules);
    const mirBuilder = new MirBuilder(abcProj);
    const arkBuilder = new ArkBuilder(sceneConfig);

    // MirBuilder.iter uses [start, end) slice semantics over abcProj.modules
    mirBuilder.iter((mirModule) => {
        arkBuilder.fromModule(mirModule);
    }, start, end);

    const batchScene = arkBuilder.scene;
    batchScene.inferTypes();
}
```

### Configuring OpenHarmony / HMS SDKs

Providing OpenHarmony (`openharmony/ets`) and/or HMS (`hms/ets`) SDK paths enables ArkAnalyzer to resolve external API signatures and infer accurate types. You can either configure SDKs via JSON (see [`tests/resources/hapler/HaplerTest.json`](./tests/resources/hapler/HaplerTest.json)):

```json
{
  "targetProjectName": "MyApp",
  "targetProjectDirectory": "",
  "sdks": [
    {
      "name": "ohosSdk",
      "path": "/path/to/sdk/default/openharmony/ets",
      "moduleName": ""
    },
    {
      "name": "hmsSdk",
      "path": "/path/to/sdk/default/hms/ets",
      "moduleName": ""
    }
  ]
}
```

```ts
const sceneConfig = new SceneConfig();
sceneConfig.buildFromJson('path/to/config.json');
const scene = Hapler.from('workdir/dump', 'modules', sceneConfig);
```

When mapping kit or bundle imports (`@kit.*`, `@ohos.*`, etc.), optional `bundleMap` / `kitsMap` entries can also be supplied through `SceneOptions` and consumed by `SdkMap`.

### Runtime & Debug Options (`HaplerConfigs`)

`HaplerConfigs` (`src/hapler/HaplerConfigs.ts`) exposes global switches for controlling lifting behavior and diagnostics:

| Option / Method | Default | Description |
| :--- | :--- | :--- |
| `HaplerConfigs.skipLibFile(enable)` (`SKIP_LIB_FILE`) | `false` | Skips third-party / library files during ABC parsing (`CodeParser`) to reduce analysis overhead. |
| `HaplerConfigs.breakThrow(enable)` (`BREAK_ON_THROW`) | `false` | Rethrows exceptions on function/module lifting errors instead of logging and continuing. |
| `HaplerConfigs.debugAsserts(enable)` | `false` | Enables internal debug assertions (`DebugAsserts`). |
| `HaplerConfigs.enableDebug(enable)` | `false` | Convenience helper that enables both `debugAsserts` and `breakThrow`. |

### Visualizing & Exporting IR

Hapler supports dumping intermediate graphs and final outputs at every stage of the pipeline:

```ts
import { AbcDotBuilder } from './src/hapler/builder/abc/AbcDotBuilder';
import { MirDotBuilder } from './src/hapler/utils/MirDotBuilder';
import { ScenePrinter } from './src/save/PrinterBuilder';

// Stage 1: ABC CFG in Graphviz DOT format
new AbcDotBuilder().build(abcProj, 'out/abc_dot');

// Stage 2: MIR CFG in Graphviz DOT format
new MirDotBuilder().build(mirProj, 'out/mir_dot');

// Stage 3: ArkIR text (.ir), DOT (.dot), TypeScript-like source (.ts), and JSON (.json)
const scenePrinter = new ScenePrinter(scene, 'out/ark', {
    noMethodBody: false,
    pureTs: true,
});
scenePrinter.dumpToIR();
scenePrinter.dumpToDot();
scenePrinter.dumpToTs();
scenePrinter.dumpToJson();
```

---

## Project Structure

```text
Hapler/
├── bin/
│   ├── BUILD.md                    # Guide to building abc-dumper from arkcompiler_runtime_core
│   └── hapler/                     # Prebuilt abc-dumper binaries (Linux/Windows, OH 5.0.0 & 5.1.0)
├── config/
│   └── arkanalyzer.json            # Default ArkAnalyzer configuration
├── docs/                           # ArkAnalyzer quick start and API documentation
├── script/
│   └── npmInstall.js               # Auto-installs OpenHarmony ohos-typescript during prebuild
├── src/
│   ├── hapler/
│   │   ├── Hapler.ts               # High-level Hapler.from() lifting entry point
│   │   ├── HaplerConfigs.ts        # Global lifting & debugging options
│   │   ├── builder/
│   │   │   ├── abc/                # Stage 1: JSON parsers, AbcBuilder, AbcDotBuilder
│   │   │   ├── mir/                # Stage 2: Abc2Mir, MirBuilder, class/func/module builders
│   │   │   └── arkir/              # Stage 3: ArkBuilder (file/class/method/block/stmt builders)
│   │   ├── model/                  # IR data models for ABC, MIR, and ArkIR intrinsics
│   │   ├── pass/
│   │   │   ├── abc/                # ABC CFG construction, dead-block elimination, lexical init
│   │   │   └── mir/                # MIR optimization & high-level syntax/class recovery passes
│   │   ├── core/ & common/ & utils/# Core CFG/pass infrastructure, SdkMap, MirDotBuilder
│   ├── core/                       # Upstream ArkAnalyzer IR, CFG, dataflow, type inference
│   ├── callgraph/                  # Call graph & pointer analysis (CHA, RTA, PTA)
│   └── save/                       # ScenePrinter (ArkIR, DOT, TypeScript, JSON)
└── tests/
    ├── hapler/                     # Hapler lifting & benchmark scripts/tests
    ├── resources/hapler/           # Sample configs & abc-dumper patches (5.0.0 / 5.1.0)
    └── unit/                       # Vitest unit test suite
```

---

## Acknowledgments

- **[ArkAnalyzer](https://gitee.com/openharmony-sig/arkanalyzer)**: Hapler is built on top of ArkAnalyzer's ArkIR model, `Scene` infrastructure, type inference, and static analysis ecosystem.
- **[OpenHarmony `arkcompiler_runtime_core`](https://gitee.com/openharmony/arkcompiler_runtime_core)**: `abc-dumper` is developed by extending the upstream `ark_disasm` disassembler.

---

## License

This project is licensed under the **Apache License 2.0**. See the [LICENSE](./LICENSE) file for details.
