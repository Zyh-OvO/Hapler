# Hapler

[English](./README.md) | 简体中文

[![License](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-4.9%2B-3178C6.svg)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933.svg)](https://nodejs.org/)
[![OpenHarmony](https://img.shields.io/badge/OpenHarmony-5.0%20%7C%205.1-0A59F7.svg)](https://www.openharmony.cn/)

**Hapler** 是一个面向 OpenHarmony / HarmonyOS 应用的 **Ark 字节码（`.abc`）静态提升框架**。项目基于 **ArkAnalyzer** 构建，通过多阶段流水线（`abc-dumper` → ABC IR → MIR → ArkIR）将 `.hap` / `.hsp` 安装包中编译后的 Panda / Ark 字节码提升为 ArkAnalyzer 的高层中间表示 **ArkIR（`Scene`）**。

通过打通二进制 `.abc` 字节码到 ArkIR 的桥梁，Hapler 使得在缺少应用源码的场景下，依然能够直接复用 ArkAnalyzer 的类型推断、控制流与调用图构建、指针分析、IR 导出以及类 TypeScript 反编译等静态分析能力。

---

## 目录

- [核心特性](#核心特性)
- [架构与提升流水线](#架构与提升流水线)
- [环境要求与安装](#环境要求与安装)
  - [克隆与构建项目](#克隆与构建项目)
  - [`abc-dumper` 预编译二进制与源码编译](#abc-dumper-预编译二进制与源码编译)
- [快速上手](#快速上手)
  - [1. 从 `.hap` / `.hsp` 提取 `.abc` 字节码](#1-从-hap--hsp-提取-abc-字节码)
  - [2. 使用 `abc-dumper` 反汇编 `.abc`](#2-使用-abc-dumper-反汇编-abc)
  - [3. 提升为 ArkAnalyzer `Scene`](#3-提升为-arkanalyzer-scene)
- [进阶用法](#进阶用法)
  - [分阶段提升与异步加载](#分阶段提升与异步加载)
  - [大型应用的分批增量提升](#大型应用的分批增量提升)
  - [配置 OpenHarmony / HMS SDK](#配置-openharmony--hms-sdk)
  - [运行与调试配置（`HaplerConfigs`）](#运行与调试配置haplerconfigs)
  - [各阶段 IR 可视化与导出](#各阶段-ir-可视化与导出)
- [项目结构](#项目结构)
- [致谢](#致谢)
- [开源协议](#开源协议)

---

## 核心特性

- **分层解耦的字节码提升流水线**：清晰划分为原始字节码解析（**ABC IR**）、类 SSA 中层语义重构（**MIR**）与高层 **ArkIR（`Scene`）** 降级三个阶段。
- **高层语言语义还原**：从底层寄存器字节码中自动恢复类继承体系、构造函数、静态/实例字段与方法、词法闭包环境、`async`/`await`、`for...in` / `for...of` 循环、数组展开、对象操作、异常捕获块（trap）以及简化后的分支条件。
- **无缝对接 ArkAnalyzer 生态**：输出标准的 ArkAnalyzer `Scene` 对象（`ArkFile`、`ArkClass`、`ArkMethod`、`Cfg` 与 ArkIR 语句），直接支持 `scene.inferTypes()`、`ScenePrinter`（IR / DOT / TypeScript / JSON 导出）、调用图构建与指针分析。
- **适配真实大型应用**：提供异步文件读取（`AbcBuilder.buildAsync`）、按模块切片分批提升（`MirBuilder.iter` + `ArkBuilder.fromModule`）以及三方库跳过选项（`HaplerConfigs.SKIP_LIB_FILE`）。
- **开箱即用的反汇编工具与补丁**：内置面向 OpenHarmony 5.0.0 与 5.1.0 的 Linux / Windows 预编译 `abc-dumper`，同时提供源码补丁以便跨平台或自定义版本编译。

---

## 架构与提升流水线

```mermaid
flowchart LR
    HAP["HAP / HSP 应用包\n(.abc 字节码)"] --> DUMPER["abc-dumper\n(扩展自 ark_disasm)"]
    DUMPER --> JSON["结构化 JSON\ncodes/ + opcode/records/literal"]
    JSON --> ABC["阶段 1: AbcBuilder\n(ABC IR 与 CFG 构建)"]
    ABC --> MIR["阶段 2: MirBuilder\n(MIR 与语义恢复 Pass)"]
    MIR --> ARK["阶段 3: ArkBuilder\n(ArkIR / Scene 构建)"]
    ARK --> DOWNSTREAM["ArkAnalyzer 下游能力\n类型推断、IR / DOT / TS 导出、CG、PTA"]
```

| 阶段 | 核心入口 | 主要职责 |
| :--- | :--- | :--- |
| **阶段 0：字节码转储** | `bin/hapler/abc-dumper-*` | 将 `.abc` 文件反汇编为结构化 JSON（`codes/*.json`、`*_opcode.json`、`*_records.json`、`*_literal.json`），保留记录表、字面量与模块数组、指令、标志位及 try-catch 元信息。 |
| **阶段 1：ABC IR** | `AbcBuilder`（`src/hapler/builder/abc/`） | 解析 JSON 数据（`OpcodeParser`、`RecordParser`、`CodeParser`），构建函数控制流图（`BuildCfg`）、清除不可达块（`DeadBlocks`）、合并顺序块（`MergeBlocks`）并初始化词法环境（`InitLex`）。 |
| **阶段 2：MIR 与语义恢复 Pass** | `MirBuilder`（`src/hapler/builder/mir/`、`src/hapler/pass/mir/`） | 将寄存器级 ABC IR 提升为带 Def-Use 链的 MIR，并依次执行恢复与优化 Pass：到达定值分析（`ReachDefWL`）、Phi 消除（`PhiEliminationOneCopy`）、词法与上下文清理（`RemoveGlobalThis`、`RemoveContext`、`EnvNaming`）、类与字段重建（`ClassDefine`、`ClassPasses`/`FieldInfer`、`ClassStatic`、`SuperReturnThis`）、高级语法恢复（`ArraySpread`、`ObjectOperation`、`AsyncMatching`、`ProcessForIn`、`ProcessForOf`、`ProcessCreateIterResult`）以及条件与 CFG 化简（`BoolElimination`、`FindAllConds`、`ReverseCond`、`SimplifyCond`、空块与空 Trap 清理）。 |
| **阶段 3：ArkIR / `Scene`** | `ArkBuilder`（`src/hapler/builder/arkir/`） | 将 `MirProj` 转换为 ArkAnalyzer 的 `Scene`（标记为 `Language.ABC` 的 `ArkFile`、`ArkClass`、`ArkMethod`、`Cfg` 与 ArkIR 语句），并通过 `SdkMap` 映射外部 SDK 引用。 |
| **可视化与导出** | `AbcDotBuilder`、`MirDotBuilder`、`ScenePrinter` | 将 ABC/MIR/ArkIR 导出为 Graphviz DOT 控制流图，或输出 ArkIR 文本、JSON 及类 TypeScript 代码。 |

---

## 环境要求与安装

### 克隆与构建项目

- **Node.js** `>= 18`（已在 Node.js 20 上验证）及 **npm**
- **Git**（首次构建时 `prebuild` 脚本需要拉取依赖）

克隆仓库、安装依赖并编译 TypeScript：

```bash
git clone <repository-url>
cd Hapler
npm install
npm run build
```

> [!NOTE]
> 执行 `npm run build` 时会自动触发 `prebuild`（`script/npmInstall.js`）。如果 `node_modules/` 中尚未安装适配 OpenHarmony 的 `ohos-typescript`（`4.9.5-r4-OpenHarmony-6.0-Release`），脚本会自动从 Gitee 拉取并安装。首次构建请确保网络畅通。

### `abc-dumper` 预编译二进制与源码编译

仓库 [`bin/hapler/`](./bin/hapler/) 目录下已提供预编译好的 `abc-dumper` 可执行文件：

| 运行平台 | OpenHarmony 5.0.0 | OpenHarmony 5.1.0 |
| :--- | :--- | :--- |
| **Linux (x64)** | `bin/hapler/abc-dumper-linux-5.0.0` | `bin/hapler/abc-dumper-linux-5.1.0` |
| **Windows (x64)** | `bin/hapler/abc-dumper-windows-5.0.0.exe` | `bin/hapler/abc-dumper-windows-5.1.0.exe` |

在 Linux 环境下，运行前请确保赋予可执行权限：

```bash
chmod +x bin/hapler/abc-dumper-linux-5.1.0
```

**从源码编译（适用于 macOS 或其他 OpenHarmony 版本）：**
`abc-dumper` 基于 OpenHarmony 官方 `arkcompiler_runtime_core` 中的 `ark_disasm` 修改而来。可参考 [`bin/BUILD.md`](./bin/BUILD.md) 拉取并构建源码，并应用 [`tests/resources/hapler/`](./tests/resources/hapler/) 目录中对应的补丁文件：

- `tests/resources/hapler/abc_dumper_5.0.0.patch`
- `tests/resources/hapler/abc_dumper_5.1.0.patch`

---

## 快速上手

### 1. 从 `.hap` / `.hsp` 提取 `.abc` 字节码

OpenHarmony 的 `.hap` / `.hsp` 包本质上是 ZIP 压缩文件，编译后的 ArkTS 字节码通常位于 `ets/modules.abc`：

```bash
unzip app.hap -d workdir/app_extracted
# 字节码路径：workdir/app_extracted/ets/modules.abc
```

### 2. 使用 `abc-dumper` 反汇编 `.abc`

运行 `abc-dumper`，传入 `.abc` 路径和输出目录（建议输出目录末级名称与 `.abc` 文件名一致，例如 `modules.abc` 对应 `modules`）：

```bash
# Linux（请根据目标应用字节码版本选择 5.0.0 或 5.1.0）
./bin/hapler/abc-dumper-linux-5.1.0 \
    workdir/app_extracted/ets/modules.abc \
    workdir/dump/modules

# Windows
.\bin\hapler\abc-dumper-windows-5.1.0.exe `
    workdir\app_extracted\ets\modules.abc `
    workdir\dump\modules
```

默认（compact 模式）会在 `workdir/dump/modules/` 下生成如下文件结构：

```text
workdir/dump/modules/
├── codes/
│   └── <package>.json
├── modules_compact_literal.json
├── modules_compact_opcode.json
└── modules_compact_records.json
```

**常用 `abc-dumper` 命令行参数：**

| 参数 | 说明 |
| :--- | :--- |
| *（默认）* | 输出紧凑格式的 `*_compact_*.json` 文件，直接作为 `Hapler.from()` 的标准输入。 |
| `--detail` | 输出格式化缩进的 `*_detail_*.json`，附带更易读的指令字符串字段（`opstr`、`toString`），适合人工调试排查。 |
| `--verbose` | 额外在输出目录生成文本反汇编文件 `<output_dir>/panda.pa`（5.1.0 需显式开启；5.0.0 默认输出）。 |
| `--quiet` / `--skip-string-literals` | 透传给底层 `ark_disasm` 反汇编器的控制选项。 |
| `--help` / `--version` | 查看命令行帮助信息或 Ark 字节码版本信息。 |

### 3. 提升为 ArkAnalyzer `Scene`

使用高层封装接口 `Hapler.from(tgtDir, name, config?, options?)` 即可一键将反汇编目录提升为 ArkAnalyzer `Scene`，随后执行类型推断并导出 ArkIR、DOT 或 TypeScript：

```ts
import { Hapler } from './src/hapler/Hapler';
import { SceneConfig, Sdk } from './src/Config';
import { ScenePrinter } from './src/save/PrinterBuilder';
import Logger, { LOG_LEVEL } from './src/utils/logger';

Logger.configure('out/hapler.log', LOG_LEVEL.ERROR, LOG_LEVEL.ERROR);

// 可选：挂载 OpenHarmony / HMS SDK 声明以获得更准确的类型推断
const sdks: Sdk[] = [
    {
        name: 'ohos',
        path: '/path/to/openharmony/sdk/ets',
        moduleName: '',
    },
];

const sceneConfig = new SceneConfig();
sceneConfig.buildConfig('MyApp', '', sdks);

// 自动读取 workdir/dump/modules/{codes, modules_compact_{opcode,records,literal}.json}
const scene = Hapler.from('workdir/dump', 'modules', sceneConfig);

// 对提升后的 Scene 运行 ArkAnalyzer 类型推断
scene.inferTypes();

// 查看提升结果
console.log(`成功提升 ${scene.getFiles().length} 个 ArkFile`);

// 导出 ArkIR、Graphviz DOT 控制流图或类 TypeScript 源码
const printer = new ScenePrinter(scene, 'out/modules', {
    noMethodBody: false,
    pureTs: true,
});
printer.dumpToIR();
printer.dumpToDot();
printer.dumpToTs();
```

使用 `ts-node` 运行脚本：

```bash
npx ts-node lift.ts
```

---

## 进阶用法

### 分阶段提升与异步加载

如果需要检查中间表示（ABC IR 或 MIR），或希望通过 `AbcBuilder.buildAsync` 并行异步读取大型 JSON 文件，可以按阶段手动调用各 Builder：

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

    // 阶段 1：异步构建 ABC IR
    const abcBuilder = new AbcBuilder();
    const abcProj = await abcBuilder.buildAsync(opcodePath, codesPath, recordsPath, literalPath);

    // 阶段 2：提升至 MIR 并执行语义恢复 Pass
    const mirBuilder = new MirBuilder(abcProj);
    const mirProj = mirBuilder.build();

    // 阶段 3：降级构建 ArkAnalyzer Scene
    const sceneConfig = new SceneConfig();
    sceneConfig.buildConfig(name, '', []);
    const arkBuilder = new ArkBuilder(sceneConfig);
    const scene = arkBuilder.fromProject(mirProj);
    scene.inferTypes();

    return { abcProj, mirProj, scene };
}
```

### 大型应用的分批增量提升

真实商业 `.hap` 应用往往包含数千个模块。为控制峰值内存占用，可以通过 `MirBuilder.iter` 按区间切片遍历模块，并配合 `ArkBuilder.fromModule` 分批构建 `Scene`：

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

    // MirBuilder.iter 内部按左闭右开区间 [start, end) 切片遍历 abcProj.modules
    mirBuilder.iter((mirModule) => {
        arkBuilder.fromModule(mirModule);
    }, start, end);

    const batchScene = arkBuilder.scene;
    batchScene.inferTypes();
}
```

### 配置 OpenHarmony / HMS SDK

挂载 OpenHarmony（`openharmony/ets`）和/或 HMS（`hms/ets`）SDK 声明路径，有助于准确解析系统 API 签名与类型信息。除了在代码中传入 `Sdk[]`，也可以通过 JSON 配置文件加载（参考 [`tests/resources/hapler/HaplerTest.json`](./tests/resources/hapler/HaplerTest.json)）：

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

若涉及 `@kit.*`、`@ohos.*` 等模块路径映射，还可通过 `SceneOptions` 传入 `bundleMap` / `kitsMap` 由 `SdkMap` 自动解析。

### 运行与调试配置（`HaplerConfigs`）

`HaplerConfigs`（`src/hapler/HaplerConfigs.ts`）提供了一组全局开关，用于控制字节码提升与调试行为：

| 配置项 / 方法 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `HaplerConfigs.skipLibFile(enable)`（`SKIP_LIB_FILE`） | `false` | 在 ABC 解析阶段（`CodeParser`）跳过三方库文件，以降低分析开销。 |
| `HaplerConfigs.breakThrow(enable)`（`BREAK_ON_THROW`） | `false` | 遇到单个函数或模块提升异常时直接抛出中断，而非记录错误日志后继续。 |
| `HaplerConfigs.debugAsserts(enable)` | `false` | 开启内部调试断言（`DebugAsserts`）。 |
| `HaplerConfigs.enableDebug(enable)` | `false` | 快捷方法，同时开启 `debugAsserts` 和 `breakThrow`。 |

### 各阶段 IR 可视化与导出

流水线的三个阶段均支持导出可视化控制流图或文本表示，便于分析与调试：

```ts
import { AbcDotBuilder } from './src/hapler/builder/abc/AbcDotBuilder';
import { MirDotBuilder } from './src/hapler/utils/MirDotBuilder';
import { ScenePrinter } from './src/save/PrinterBuilder';

// 阶段 1：导出 ABC 层 CFG（Graphviz DOT）
new AbcDotBuilder().build(abcProj, 'out/abc_dot');

// 阶段 2：导出 MIR 层 CFG（Graphviz DOT）
new MirDotBuilder().build(mirProj, 'out/mir_dot');

// 阶段 3：导出 ArkIR（.ir）、DOT（.dot）、类 TypeScript（.ts）及 JSON（.json）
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

## 项目结构

```text
Hapler/
├── bin/
│   ├── BUILD.md                    # 基于 arkcompiler_runtime_core 编译 abc-dumper 的说明
│   └── hapler/                     # 预编译 abc-dumper 二进制（Linux/Windows，OH 5.0.0 & 5.1.0）
├── config/
│   └── arkanalyzer.json            # ArkAnalyzer 默认配置文件
├── docs/                           # ArkAnalyzer 快速入门与 API 文档
├── script/
│   └── npmInstall.js               # prebuild 阶段自动安装 OpenHarmony ohos-typescript
├── src/
│   ├── hapler/
│   │   ├── Hapler.ts               # 高层统一入口 Hapler.from()
│   │   ├── HaplerConfigs.ts        # 全局提升与调试开关
│   │   ├── builder/
│   │   │   ├── abc/                # 阶段 1：JSON 解析器、AbcBuilder、AbcDotBuilder
│   │   │   ├── mir/                # 阶段 2：Abc2Mir、MirBuilder 及类/函数/模块构建器
│   │   │   └── arkir/              # 阶段 3：ArkBuilder（文件/类/方法/基本块/语句构建器）
│   │   ├── model/                  # ABC、MIR 及 ArkIR 内建指令数据模型
│   │   ├── pass/
│   │   │   ├── abc/                # ABC CFG 构建、死块消除、词法环境初始化
│   │   │   └── mir/                # MIR 优化与高层语法/类结构恢复 Pass
│   │   ├── core/ & common/ & utils/# 基础 CFG/Pass 框架、SdkMap、MirDotBuilder
│   ├── core/                       # 上游 ArkAnalyzer IR、CFG、数据流与类型推断模块
│   ├── callgraph/                  # 调用图与指针分析（CHA、RTA、PTA）
│   └── save/                       # ScenePrinter（ArkIR、DOT、TypeScript、JSON 导出）
└── tests/
    ├── hapler/                     # Hapler 提升测试与基准测试脚本
    ├── resources/hapler/           # 示例配置与 abc-dumper 源码补丁（5.0.0 / 5.1.0）
    └── unit/                       # Vitest 单元测试套件
```

---

## 致谢

- **[ArkAnalyzer](https://gitee.com/openharmony-sig/arkanalyzer)**：Hapler 基于 ArkAnalyzer 的 ArkIR 数据模型、`Scene` 基础设施、类型推断及静态分析框架构建。
- **[OpenHarmony `arkcompiler_runtime_core`](https://gitee.com/openharmony/arkcompiler_runtime_core)**：`abc-dumper` 基于上游 `ark_disasm` 反汇编器扩展实现。

---

## 开源协议

本项目基于 **Apache License 2.0** 协议开源，详见 [LICENSE](./LICENSE) 文件。
