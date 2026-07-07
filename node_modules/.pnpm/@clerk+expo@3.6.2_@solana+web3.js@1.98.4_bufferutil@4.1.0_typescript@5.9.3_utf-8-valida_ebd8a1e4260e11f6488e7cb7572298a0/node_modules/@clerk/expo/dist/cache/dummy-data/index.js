Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
let src_cache_dummy_data_client_resource = require("./client-resource");
let src_cache_dummy_data_environment_resource = require("./environment-resource");

Object.defineProperty(exports, 'DUMMY_CLERK_CLIENT_RESOURCE', {
  enumerable: true,
  get: function () {
    return src_cache_dummy_data_client_resource.DUMMY_CLERK_CLIENT_RESOURCE;
  }
});
Object.defineProperty(exports, 'DUMMY_CLERK_ENVIRONMENT_RESOURCE', {
  enumerable: true,
  get: function () {
    return src_cache_dummy_data_environment_resource.DUMMY_CLERK_ENVIRONMENT_RESOURCE;
  }
});