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
import * as path from 'path';

let config: SceneConfig = new SceneConfig();
config.buildFromProjectDir("/Users/zengyuhui/DevEcoStudioProjects/abc2arkir");
let scene = new Scene();
scene.buildSceneFromProjectDir(config);
scene.inferTypes();

let printer = new ScenePrinter(scene, './output/sourcecode', { noMethodBody: false, pureTs: true });
printer.dumpToTs();
// printer.dumpToDot();

// for (let f of scene.getFiles()) {
//     printer.printer.dumpToTs(f, path.join('output_ts_2', f.getName()));
// }

debugger;