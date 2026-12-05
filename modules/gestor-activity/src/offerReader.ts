import { NativeModule, requireOptionalNativeModule } from 'expo-modules-core';

export type ReaderEvent = { generation: number; vehicleId: number; shiftId: number; tokens: string };
declare class OfferReader extends NativeModule<{ offer: (event: ReaderEvent) => void }> {
  connected(): boolean;
  openSettings(): void;
  arm(vehicleId: number, shiftId: number): void;
  result(generation: number, signal: string, label: string): void;
}
export const offerReader = requireOptionalNativeModule<OfferReader>('GestorOfferReader');
