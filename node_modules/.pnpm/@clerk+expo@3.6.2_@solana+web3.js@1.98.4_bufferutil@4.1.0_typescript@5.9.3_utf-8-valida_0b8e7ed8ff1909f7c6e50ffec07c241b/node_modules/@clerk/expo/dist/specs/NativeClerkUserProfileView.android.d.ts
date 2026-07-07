import type { NativeSyntheticEvent, ViewProps } from 'react-native';
type ProfileEvent = Readonly<{
    type: string;
}>;
interface NativeProps extends ViewProps {
    isDismissible?: boolean;
    onProfileEvent?: (event: NativeSyntheticEvent<ProfileEvent>) => void;
}
declare const _default: import("react").ComponentType<NativeProps>;
export default _default;
//# sourceMappingURL=NativeClerkUserProfileView.android.d.ts.map