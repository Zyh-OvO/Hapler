# ark_dumper使用文档

## 方式1：自行编译构建

### OpenHarmony环境搭建

#### 获取docker
```bash
docker pull swr.cn-south-1.myhuaweicloud.com/openharmony-docker/docker_oh_standard:3.2
```

#### 进入docker
```bash
docker run -it --name zyh_abc -v /home/yuhui/hdd/openharmony-docker:/home/openharmony swr.cn-south-1.myhuaweicloud.com/openharmony-docker/docker_oh_standard:3.2
```

#### 获取OH5.0源码
```bash
wget https://gitee.com/link?target=https%3A%2F%2Frepo.huaweicloud.com%2Fopenharmony%2Fos%2F5.0.0-Release%2Fcode-v5.0.0-Release.tar.gz
```

#### 把下载下来的压缩包改个名然后解压

```bash
tar -xzvf code-v5.0.0-Release.tar.gz
```

### 编译构建ark_dumper

#### 应用patch:

```bash
cd /home/openharmony/OpenHarmony-v5.0.0-Release/OpenHarmony/arkcompiler/runtime_core
git checkout OpenHarmony-v5.0.0-Release
git apply /{path}/abc2json.patch
```

#### 编译构建

```bash
./build.sh --product-name rk3568 --build-target arkcompiler/runtime_core:ark_host_linux_tools_packages
```

### ark_dumper反编译abc字节码

```bash
cd /home/openharmony/OpenHarmony-v5.0.0-Release/OpenHarmony/out/rk3568/clang_x64/arkcompiler/runtime_core
./ark_disasm --verbose test.abc output.pa
```

## 方式2：使用构建好的ark_dumper

构建好的ark_dumper位于bin目录下

```bash
./ark_dumper_linux_x86_64 --verbose test.abc output.pa
```