// Optional, per-Scene observation only. No observer is installed by default.
import type { Scene } from '../../Scene';
import type { Stmt } from '../../core/base/Stmt';
import type { MethodSignature } from '../../core/model/ArkSignature';

export interface CallGraphConnectivityObserver {
    classify(stmt: Stmt, caller: MethodSignature, category: 'Direct' | 'Indirect'): void;
    target(stmt: Stmt, caller: MethodSignature, callee: MethodSignature): void;
}

const observers = new WeakMap<Scene, CallGraphConnectivityObserver>();

export function setConnectivityObserver(scene: Scene, observer?: CallGraphConnectivityObserver): void {
    if (observer) {
        observers.set(scene, observer);
    } else {
        observers.delete(scene);
    }
}

export function getConnectivityObserver(scene: Scene): CallGraphConnectivityObserver | undefined {
    return observers.get(scene);
}
