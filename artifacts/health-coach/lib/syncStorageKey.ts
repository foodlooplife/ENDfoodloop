/**
 * AsyncStorage key for the main FoodLoop persisted state blob.
 * Exported here so AppStateSyncManager can read it without importing
 * the full FoodLoopContext (which is a React module).
 */
export const STORAGE_KEY = "foodloop_state_v1";
