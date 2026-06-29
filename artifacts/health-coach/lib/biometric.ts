import * as LocalAuthentication from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const BIOMETRIC_ELIGIBLE_KEY = "foodloop_biometric_eligible";

export type BiometricType = "face" | "fingerprint" | "none";

export interface BiometricCapability {
  supported: boolean;
  enrolled: boolean;
  type: BiometricType;
  label: string;
}

function biometricTypeFromTypes(types: LocalAuthentication.AuthenticationType[]): BiometricType {
  if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) return "face";
  if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) return "fingerprint";
  return "none";
}

function labelForType(type: BiometricType): string {
  if (type === "face") return Platform.OS === "ios" ? "Mit Face ID anmelden" : "Mit Gesichtserkennung anmelden";
  if (type === "fingerprint") return Platform.OS === "ios" ? "Mit Touch ID anmelden" : "Mit Fingerabdruck anmelden";
  return "Mit Biometrie anmelden";
}

export async function getBiometricCapability(): Promise<BiometricCapability> {
  if (Platform.OS === "web") {
    return { supported: false, enrolled: false, type: "none", label: "" };
  }
  try {
    const supported = await LocalAuthentication.hasHardwareAsync();
    if (!supported) return { supported: false, enrolled: false, type: "none", label: "" };
    const enrolled = await LocalAuthentication.isEnrolledAsync();
    const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
    const type = biometricTypeFromTypes(types);
    return { supported, enrolled, type, label: labelForType(type) };
  } catch {
    return { supported: false, enrolled: false, type: "none", label: "" };
  }
}

export async function authenticateWithBiometric(type: BiometricType): Promise<boolean> {
  try {
    const promptMessage =
      type === "face"
        ? "FoodLoop freischalten"
        : type === "fingerprint"
        ? "FoodLoop freischalten"
        : "FoodLoop freischalten";
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      fallbackLabel: "Passwort verwenden",
      cancelLabel: "Abbrechen",
      disableDeviceFallback: false,
    });
    return result.success;
  } catch {
    return false;
  }
}

export async function setBiometricEligible(): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    await SecureStore.setItemAsync(BIOMETRIC_ELIGIBLE_KEY, "1");
  } catch {
  }
}

export async function isBiometricEligible(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  try {
    const val = await SecureStore.getItemAsync(BIOMETRIC_ELIGIBLE_KEY);
    return val === "1";
  } catch {
    return false;
  }
}

export async function clearBiometricEligible(): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    await SecureStore.deleteItemAsync(BIOMETRIC_ELIGIBLE_KEY);
  } catch {
  }
}
