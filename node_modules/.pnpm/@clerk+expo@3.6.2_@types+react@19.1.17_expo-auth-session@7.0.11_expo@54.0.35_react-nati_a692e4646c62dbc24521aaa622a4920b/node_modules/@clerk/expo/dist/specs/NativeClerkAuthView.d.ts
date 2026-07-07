import type { NativeSyntheticEvent, ViewProps } from 'react-native';
type AuthEvent = Readonly<{
    type: string;
}>;
interface NativeProps extends ViewProps {
    mode?: string;
    isDismissible?: boolean;
    onAuthEvent?: (event: NativeSyntheticEvent<AuthEvent>) => void;
}
declare const NativeClerkAuthView: import("react").ComponentType<NativeProps> | null;
export default NativeClerkAuthView;
//# sourceMappingURL=NativeClerkAuthView.d.ts.map