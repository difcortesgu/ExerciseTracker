/**
 * Bundled `.wav` files (the workout beeps, S3-13) resolve to a Metro asset id; under Jest,
 * jest-expo's asset transformer turns them into `1`. expo-audio accepts the id as a source.
 */
declare module '*.wav' {
  const asset: number;
  export default asset;
}
