// Copyright 2016-2025, Pulumi Corporation.  All rights reserved.

import * as aws from "@pulumi/aws";

// Create a bucket each for TPS reports and their archived zips.
const tpsReports = new aws.s3.Bucket("tpsReports");
const tpsZips = new aws.s3.Bucket("tpsZips");

// Anytime a new TPS Report is uploaded, archive it in a zipfile.
tpsReports.onObjectCreated("zipTpsReports", new aws.lambda.CallbackFunction<aws.s3.BucketEvent, void>("zipTpsReports", {
    runtime: aws.lambda.Runtime.NodeJS24dX,
    callback: async (e) => {
        const admZip = require("adm-zip");
        const { S3 } = require("@aws-sdk/client-s3");
        const s3 = new S3({});
        for (const rec of e.Records || []) {
            const zip = new admZip();
            // The key in an S3 event is URL-encoded: a space, for example, is a plus sign.
            const [ buck, key ] = [ rec.s3.bucket.name, decodeURIComponent(rec.s3.object.key.replace(/\+/g, " ")) ];
            console.log(`Zipping ${buck}/${key} into ${tpsZips.bucket.get()}/${key}.zip`);
            const data = await s3.getObject({ Bucket: buck, Key: key });
            zip.addFile(key, await data.Body.transformToByteArray());
            await s3.putObject({
                Bucket: tpsZips.bucket.get(),
                Key: `${key}.zip`,
                Body: zip.toBuffer(),
            });
        }
    },
}));

// Finally, export the zipfile bucket name, for ease of access.
export const tpsReportsBucket = tpsReports.bucket;
export const tpsZipsBucket = tpsZips.bucket;
