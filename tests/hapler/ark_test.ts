/*
 * Copyright (c) 2024 Huawei Device Co., Ltd.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { SceneConfig } from '../../src/Config';
import { ScenePrinter } from '../../src/save/PrinterBuilder';
import { Scene } from '../../src/Scene';
import path from 'path';
import fs from 'fs';
// import { scene2tree } from '../../evaluation/scene2tree_2';
// import { scene2tree } from '../../evaluation/scene2tree';

let config: SceneConfig = new SceneConfig();

// app_Clock_Demo
// config.buildFromProjectDir("/home/abc2ArkIR/testset/ArkTSClock/entry/src/main/ets");

// app_Music_Demo
// config.buildFromProjectDir("/home/abc2ArkIR/testset/ArkTSDistributedMusicPlayer/entry/src/main/ets");

config.buildFromProjectDir("/Users/zengyuhui/code/testset/ArkTSDistributedMusicPlayer/entry/src/main/ets");

let scene = new Scene();
scene.buildSceneFromProjectDir(config);
scene.inferTypes();

// let outputDir = 'output/app_Music_Demo';

// let printer = new ScenePrinter(scene, `${outputDir}/origints`, { noMethodBody: false, pureTs: true });
// printer.dumpToTs();
// printer.dumpToDot();

debugger;