// Push notifications, in the browser preview: none. Phones use push.native.ts instead; keep the
// two files' exports the same.
export function PushAlerts(props: { employeeId: number | undefined }): null {
  return null;
}

export function usePushBlocked(): boolean {
  return false;
}

export function setBadge(count: number): void {}

export function forgetPush(signedOutOnServer: boolean): void {}
