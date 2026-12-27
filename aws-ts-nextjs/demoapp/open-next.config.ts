// Copyright 2016-2026, Pulumi Corporation.  All rights reserved.

const config = {
  default: {},
  dangerous: {
    // The tag cache is for revalidateTag and revalidatePath, which the app does not use.
    // Without this setting, OpenNext expects a DynamoDB table for it.
    disableTagCache: true,
  },
};

export default config;
