# Building

## Upstream project introduction:

https://gitee.com/openharmony/arkcompiler_runtime_core/wikis/Runtime_Core%E4%BB%A3%E7%A0%81%E6%8F%90%E4%BA%A4%E9%AA%8C%E8%AF%81

## How to build

```shell

// download source code
mkdir ark
repo init -u https://gitee.com/ark-standalone-build/manifest.git -b master
repo sync --force-sync -c -j8
repo forall -c 'git lfs pull'

// install compiler and binary tools
./prebuilts_download.sh

// compile
python ark.py x64.debug ark_disasm
```