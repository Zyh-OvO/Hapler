export function getCallStack(): string[] {
    const stack = new Error().stack || '';
    // 移除第一行 "Error" 和当前函数的调用
    const callSites = stack.split('\n').slice(2);
    // 清理每一行
    return callSites.map(line => line.trim());
}