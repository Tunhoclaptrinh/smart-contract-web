import "../registerLocales";
import { withPermission } from "@/shared/auth/Can";
import { useCurrentUser } from "@/shared/auth/session";
import { PageState } from "@/shared/ui/PageState";
import { DevicePanel } from "../device/DevicePanel";
import { useSigningDevice } from "../device/useSigningDevice";
import styles from "./DevicePage.module.css";
import { ContractDevicePage } from "./ContractDevicePage";

/**
 * The separate device simulator, outside the contract workspace. Each request still requires
 * authentication as its assigned signer.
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
