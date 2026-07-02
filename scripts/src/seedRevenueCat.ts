import { getUncachableRevenueCatClient } from "./revenueCatClient";

import {
  listProjects,
  createProject,
  listApps,
  createApp,
  listAppPublicApiKeys,
  listProducts,
  createProduct,
  listEntitlements,
  createEntitlement,
  attachProductsToEntitlement,
  listOfferings,
  createOffering,
  updateOffering,
  listPackages,
  createPackages,
  attachProductsToPackage,
  type App,
  type Product,
  type Project,
  type Entitlement,
  type Offering,
  type Package,
  type CreateProductData,
} from "@replit/revenuecat-sdk";

const PROJECT_NAME = "FoodLoop";

const APP_STORE_APP_NAME = "FoodLoop iOS";
const APP_STORE_BUNDLE_ID = "com.foodloop.healthcoach";
const PLAY_STORE_APP_NAME = "FoodLoop Android";
const PLAY_STORE_PACKAGE_NAME = "com.foodloop.healthcoach";

const ENTITLEMENT_IDENTIFIER = "premium";
const ENTITLEMENT_DISPLAY_NAME = "FoodLoop Premium";

const OFFERING_IDENTIFIER = "default";
const OFFERING_DISPLAY_NAME = "FoodLoop Default Offering";

type TestStorePricesResponse = {
  object: string;
  prices: { amount_micros: number; currency: string }[];
};

type SubscriptionDuration = NonNullable<
  NonNullable<CreateProductData["body"]["subscription"]>["duration"]
>;

interface TierConfig {
  productIdentifier: string;
  playStoreIdentifier: string;
  displayName: string;
  userFacingTitle: string;
  duration: SubscriptionDuration;
  packageIdentifier: string;
  packageDisplayName: string;
  prices: { amount_micros: number; currency: string }[];
}

const TIERS: TierConfig[] = [
  {
    productIdentifier: "foodloop_athlete_monthly",
    playStoreIdentifier: "foodloop_athlete_monthly:monthly",
    displayName: "FoodLoop Athlete",
    userFacingTitle: "FoodLoop Athlete",
    duration: "P1M",
    packageIdentifier: "$rc_monthly",
    packageDisplayName: "Athlete Monthly",
    prices: [
      { amount_micros: 9990000, currency: "USD" },
      { amount_micros: 9990000, currency: "EUR" },
    ],
  },
  {
    productIdentifier: "foodloop_longevity_monthly",
    playStoreIdentifier: "foodloop_longevity_monthly:monthly",
    displayName: "FoodLoop Longevity",
    userFacingTitle: "FoodLoop Longevity",
    duration: "P1M",
    packageIdentifier: "$rc_monthly",
    packageDisplayName: "Longevity Monthly",
    prices: [
      { amount_micros: 19990000, currency: "USD" },
      { amount_micros: 19990000, currency: "EUR" },
    ],
  },
];

async function seedRevenueCat() {
  const client = await getUncachableRevenueCatClient();

  let project: Project;
  const { data: existingProjects, error: listProjectsError } = await listProjects({
    client,
    query: { limit: 20 },
  });

  if (listProjectsError) throw new Error("Failed to list projects");

  const existingProject = existingProjects.items?.find((p) => p.name === PROJECT_NAME);

  if (existingProject) {
    console.log("Project already exists:", existingProject.id);
    project = existingProject;
  } else {
    const { data: newProject, error: createProjectError } = await createProject({
      client,
      body: { name: PROJECT_NAME },
    });
    if (createProjectError) throw new Error("Failed to create project");
    console.log("Created project:", newProject.id);
    project = newProject;
  }

  const { data: apps, error: listAppsError } = await listApps({
    client,
    path: { project_id: project.id },
    query: { limit: 20 },
  });

  if (listAppsError || !apps || apps.items.length === 0) {
    throw new Error("No apps found for project");
  }

  let testStoreApp: App | undefined = apps.items.find((a) => a.type === "test_store");
  let appStoreApp: App | undefined = apps.items.find((a) => a.type === "app_store");
  let playStoreApp: App | undefined = apps.items.find((a) => a.type === "play_store");

  if (!testStoreApp) {
    throw new Error("No test store app found — RevenueCat should create one automatically with the project");
  }
  console.log("Test Store app:", testStoreApp.id);

  if (!appStoreApp) {
    const { data: newApp, error } = await createApp({
      client,
      path: { project_id: project.id },
      body: {
        name: APP_STORE_APP_NAME,
        type: "app_store",
        app_store: { bundle_id: APP_STORE_BUNDLE_ID },
      },
    });
    if (error) throw new Error("Failed to create App Store app");
    appStoreApp = newApp;
    console.log("Created App Store app:", appStoreApp.id);
  } else {
    console.log("App Store app:", appStoreApp.id);
  }

  if (!playStoreApp) {
    const { data: newApp, error } = await createApp({
      client,
      path: { project_id: project.id },
      body: {
        name: PLAY_STORE_APP_NAME,
        type: "play_store",
        play_store: { package_name: PLAY_STORE_PACKAGE_NAME },
      },
    });
    if (error) throw new Error("Failed to create Play Store app");
    playStoreApp = newApp;
    console.log("Created Play Store app:", playStoreApp.id);
  } else {
    console.log("Play Store app:", playStoreApp.id);
  }

  const { data: existingProducts, error: listProductsError } = await listProducts({
    client,
    path: { project_id: project.id },
    query: { limit: 100 },
  });

  if (listProductsError) throw new Error("Failed to list products");

  const ensureProduct = async (
    targetApp: App,
    label: string,
    productIdentifier: string,
    displayName: string,
    userFacingTitle: string,
    duration: SubscriptionDuration,
    isTestStore: boolean,
  ): Promise<Product> => {
    const existing = existingProducts.items?.find(
      (p) => p.store_identifier === productIdentifier && p.app_id === targetApp.id,
    );
    if (existing) {
      console.log(`${label} product already exists: ${existing.id}`);
      return existing;
    }

    const body: CreateProductData["body"] = {
      store_identifier: productIdentifier,
      app_id: targetApp.id,
      type: "subscription",
      display_name: displayName,
    };

    if (isTestStore) {
      body.subscription = { duration };
      body.title = userFacingTitle;
    }

    const { data: created, error } = await createProduct({
      client,
      path: { project_id: project.id },
      body,
    });

    if (error) throw new Error(`Failed to create ${label} product: ${JSON.stringify(error)}`);
    console.log(`Created ${label} product: ${created.id}`);
    return created;
  };

  let entitlement: Entitlement;
  const { data: existingEntitlements, error: listEntitlementsError } = await listEntitlements({
    client,
    path: { project_id: project.id },
    query: { limit: 20 },
  });

  if (listEntitlementsError) throw new Error("Failed to list entitlements");

  const existingEntitlement = existingEntitlements.items?.find(
    (e) => e.lookup_key === ENTITLEMENT_IDENTIFIER,
  );

  if (existingEntitlement) {
    console.log("Entitlement already exists:", existingEntitlement.id);
    entitlement = existingEntitlement;
  } else {
    const { data: newEntitlement, error } = await createEntitlement({
      client,
      path: { project_id: project.id },
      body: {
        lookup_key: ENTITLEMENT_IDENTIFIER,
        display_name: ENTITLEMENT_DISPLAY_NAME,
      },
    });
    if (error) throw new Error("Failed to create entitlement");
    console.log("Created entitlement:", newEntitlement.id);
    entitlement = newEntitlement;
  }

  let offering: Offering;
  const { data: existingOfferings, error: listOfferingsError } = await listOfferings({
    client,
    path: { project_id: project.id },
    query: { limit: 20 },
  });

  if (listOfferingsError) throw new Error("Failed to list offerings");

  const existingOffering = existingOfferings.items?.find(
    (o) => o.lookup_key === OFFERING_IDENTIFIER,
  );

  if (existingOffering) {
    console.log("Offering already exists:", existingOffering.id);
    offering = existingOffering;
  } else {
    const { data: newOffering, error } = await createOffering({
      client,
      path: { project_id: project.id },
      body: {
        lookup_key: OFFERING_IDENTIFIER,
        display_name: OFFERING_DISPLAY_NAME,
      },
    });
    if (error) throw new Error("Failed to create offering");
    console.log("Created offering:", newOffering.id);
    offering = newOffering;
  }

  if (!offering.is_current) {
    const { error } = await updateOffering({
      client,
      path: { project_id: project.id, offering_id: offering.id },
      body: { is_current: true },
    });
    if (error) throw new Error("Failed to set offering as current");
    console.log("Set offering as current");
  }

  for (const tier of TIERS) {
    console.log(`\n--- Processing tier: ${tier.displayName} ---`);

    const testProduct = await ensureProduct(
      testStoreApp,
      `Test Store (${tier.displayName})`,
      tier.productIdentifier,
      tier.displayName,
      tier.userFacingTitle,
      tier.duration,
      true,
    );

    const appStoreProduct = await ensureProduct(
      appStoreApp,
      `App Store (${tier.displayName})`,
      tier.productIdentifier,
      tier.displayName,
      tier.userFacingTitle,
      tier.duration,
      false,
    );

    const playStoreProduct = await ensureProduct(
      playStoreApp,
      `Play Store (${tier.displayName})`,
      tier.playStoreIdentifier,
      tier.displayName,
      tier.userFacingTitle,
      tier.duration,
      false,
    );

    const { data: priceData, error: priceError } = await client.post<TestStorePricesResponse>({
      url: "/projects/{project_id}/products/{product_id}/test_store_prices",
      path: { project_id: project.id, product_id: testProduct.id },
      body: { prices: tier.prices },
    });

    if (priceError) {
      if (
        typeof priceError === "object" &&
        "type" in priceError &&
        priceError["type"] === "resource_already_exists"
      ) {
        console.log("Test store prices already exist for this product");
      } else {
        console.warn("Warning: Failed to add test store prices:", JSON.stringify(priceError));
      }
    } else {
      console.log("Added test store prices:", JSON.stringify(priceData));
    }

    const { error: attachEntitlementError } = await attachProductsToEntitlement({
      client,
      path: { project_id: project.id, entitlement_id: entitlement.id },
      body: {
        product_ids: [testProduct.id, appStoreProduct.id, playStoreProduct.id],
      },
    });

    if (attachEntitlementError) {
      if (
        attachEntitlementError.type === "unprocessable_entity_error" ||
        (attachEntitlementError as any).type === "resource_already_exists"
      ) {
        console.log("Product already attached to entitlement");
      } else {
        throw new Error(`Failed to attach products to entitlement: ${JSON.stringify(attachEntitlementError)}`);
      }
    } else {
      console.log("Attached products to entitlement");
    }

    const { data: existingPackages, error: listPackagesError } = await listPackages({
      client,
      path: { project_id: project.id, offering_id: offering.id },
      query: { limit: 20 },
    });

    if (listPackagesError) throw new Error("Failed to list packages");

    const pkgLookupKey = `${tier.productIdentifier}_pkg`;
    const existingPackage = existingPackages.items?.find((p) => p.lookup_key === pkgLookupKey);

    let pkg: Package;
    if (existingPackage) {
      console.log("Package already exists:", existingPackage.id);
      pkg = existingPackage;
    } else {
      const { data: newPackage, error } = await createPackages({
        client,
        path: { project_id: project.id, offering_id: offering.id },
        body: {
          lookup_key: pkgLookupKey,
          display_name: tier.packageDisplayName,
        },
      });
      if (error) throw new Error(`Failed to create package: ${JSON.stringify(error)}`);
      console.log("Created package:", newPackage.id);
      pkg = newPackage;
    }

    const { error: attachPackageError } = await attachProductsToPackage({
      client,
      path: { project_id: project.id, package_id: pkg.id },
      body: {
        products: [
          { product_id: testProduct.id, eligibility_criteria: "all" },
          { product_id: appStoreProduct.id, eligibility_criteria: "all" },
          { product_id: playStoreProduct.id, eligibility_criteria: "all" },
        ],
      },
    });

    if (attachPackageError) {
      if (
        (attachPackageError as any).type === "unprocessable_entity_error" ||
        (attachPackageError as any).message?.includes("Cannot attach product")
      ) {
        console.log("Products already attached to package");
      } else {
        throw new Error(`Failed to attach products to package: ${JSON.stringify(attachPackageError)}`);
      }
    } else {
      console.log("Attached products to package");
    }
  }

  const { data: testStoreApiKeys } = await listAppPublicApiKeys({
    client,
    path: { project_id: project.id, app_id: testStoreApp.id },
  });
  const { data: appStoreApiKeys } = await listAppPublicApiKeys({
    client,
    path: { project_id: project.id, app_id: appStoreApp.id },
  });
  const { data: playStoreApiKeys } = await listAppPublicApiKeys({
    client,
    path: { project_id: project.id, app_id: playStoreApp.id },
  });

  console.log("\n====================");
  console.log("RevenueCat setup complete!");
  console.log("Project ID:", project.id);
  console.log("Test Store App ID:", testStoreApp.id);
  console.log("App Store App ID:", appStoreApp.id);
  console.log("Play Store App ID:", playStoreApp.id);
  console.log("Entitlement Identifier:", ENTITLEMENT_IDENTIFIER);
  console.log("Public API Keys - Test Store:", testStoreApiKeys?.items.map((i) => i.key).join(", ") ?? "N/A");
  console.log("Public API Keys - App Store:", appStoreApiKeys?.items.map((i) => i.key).join(", ") ?? "N/A");
  console.log("Public API Keys - Play Store:", playStoreApiKeys?.items.map((i) => i.key).join(", ") ?? "N/A");
  console.log("\nSet these environment variables:");
  console.log("  REVENUECAT_PROJECT_ID=" + project.id);
  console.log("  REVENUECAT_TEST_STORE_APP_ID=" + testStoreApp.id);
  console.log("  REVENUECAT_APPLE_APP_STORE_APP_ID=" + appStoreApp.id);
  console.log("  REVENUECAT_GOOGLE_PLAY_STORE_APP_ID=" + playStoreApp.id);
  console.log("  EXPO_PUBLIC_REVENUECAT_TEST_API_KEY=" + (testStoreApiKeys?.items[0]?.key ?? "N/A"));
  console.log("  EXPO_PUBLIC_REVENUECAT_IOS_API_KEY=" + (appStoreApiKeys?.items[0]?.key ?? "N/A"));
  console.log("  EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY=" + (playStoreApiKeys?.items[0]?.key ?? "N/A"));
  console.log("====================\n");
}

seedRevenueCat().catch((err: unknown) => {
  console.error("Error seeding RevenueCat:", err instanceof Error ? err.message : err);
  process.exit(1);
});
