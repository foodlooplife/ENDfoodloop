#import <React/RCTBridgeModule.h>

@interface RCT_EXTERN_MODULE(FoodLoopSiriModule, NSObject)

RCT_EXTERN_METHOD(
  donateActivity:(NSString *)activityType
  title:(NSString *)title
  userInfo:(NSDictionary *)userInfo
  resolver:(RCTPromiseResolveBlock)resolve
  rejecter:(RCTPromiseRejectBlock)reject
)

@end
