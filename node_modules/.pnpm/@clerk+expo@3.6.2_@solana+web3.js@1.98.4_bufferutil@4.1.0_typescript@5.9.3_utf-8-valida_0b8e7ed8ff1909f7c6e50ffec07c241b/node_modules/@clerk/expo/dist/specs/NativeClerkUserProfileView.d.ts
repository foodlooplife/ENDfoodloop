import type { NativeSyntheticEvent, ViewProps } from 'react-native';
type ProfileEvent = Readonly<{
    type: string;
}>;
interface NativeProps extends ViewProps {
    isDismissible?: boolean;
    onProfileEvent?: (event: NativeSyntheticEvent<ProfileEvent>) => void;
}
declare const NativeClerkUserProfileView: import("react").ComponentType<NativeProps> | null;
export default NativeClerkUserProfileView;
//# sourceMappingURL=NativeClerkUserProfileView.d.ts.map