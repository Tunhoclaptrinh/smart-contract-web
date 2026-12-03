import "../registerLocales";
import { withPermission } from "@/shared/auth/Can";
import { useCurrentUser } from "@/shared/auth/session";
import { PageState } from "@/shared/ui/PageState";
import { DevicePanel } from "../device/DevicePanel";
import { useSigningDevice } from "../device/useSigningDevice";
import styles from "./DevicePage.module.css";
import { ContractDevicePage } from "./ContractDevicePage";

/**
 * The phone side of signing: sign in on a phone with the same account, open /device, and the
 * signing requests sent from the computer appear here as on a signing app. Full screen, outside
 * the app layout, so it feels like the separate app it stands for.
 */
function DevicePage() {
  const user = useCurrentUser();
  const device = useSigningDevice(user.id);
  if (device.loading) return <PageState kind="loading" />;
  if (!device.enabled) return <ContractDevicePage />;
  return (
    <main className={styles.page}>
      <div className={styles.frame}>
        <DevicePanel device={device} variant="page" />
      </div>
    </main>
  );
}

export default withPermission(DevicePage, "signing:sign");
