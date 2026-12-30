//go:build Aws || all
// +build Aws all

package test

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"path"
	"strings"
	"testing"
	"time"

	"github.com/aws/aws-sdk-go/aws"
	"github.com/aws/aws-sdk-go/aws/session"
	"github.com/aws/aws-sdk-go/service/ec2"
	"github.com/pulumi/examples/misc/test/helpers"
	"github.com/pulumi/pulumi/pkg/v3/testing/integration"
	"github.com/pulumi/pulumi/sdk/v3/go/common/resource"
	"github.com/stretchr/testify/assert"
)

func TestAccAwsGoAssumeRole(t *testing.T) {
	nanos := time.Now().UnixNano()
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-go-assume-role", "create-role"),
			Config: map[string]string{
				"aws-go-create-role:unprivilegedUsername": fmt.Sprintf("unpriv-go-%d", nanos),
			},
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsGoEks(t *testing.T) {
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-go-eks"),
			ExtraRuntimeValidation: func(t *testing.T, stack integration.RuntimeValidationStackInfo) {
				maxWait := 10 * time.Minute
				endpoint := stack.Outputs["url"].(string)
				helpers.AssertHTTPResultWithRetry(t, endpoint, nil, maxWait, func(body string) bool {
					return assert.Contains(t, body, "Hello Kubernetes bootcamp!")
				})
			},
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsGoFargate(t *testing.T) {
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-go-fargate"),
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsGoS3FolderComponent(t *testing.T) {
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-go-s3-folder-component"),
			ExtraRuntimeValidation: func(t *testing.T, stack integration.RuntimeValidationStackInfo) {
				maxWait := 10 * time.Minute
				endpoint := stack.Outputs["websiteUrl"].(string)
				helpers.AssertHTTPResultWithRetry(t, endpoint, nil, maxWait, func(body string) bool {
					return assert.Contains(t, body, "Hello, world!")
				})
			},
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsGoWebserver(t *testing.T) {
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-go-webserver"),
			ExtraRuntimeValidation: func(t *testing.T, stack integration.RuntimeValidationStackInfo) {
				maxWait := 10 * time.Minute
				endpoint := stack.Outputs["publicIp"].(string)
				helpers.AssertHTTPResultWithRetry(t, endpoint, nil, maxWait, func(body string) bool {
					return assert.Contains(t, body, "Hello, World!")
				})
			},
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsHclS3Folder(t *testing.T) {
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir:            path.Join(getCwd(t), "..", "..", "aws-hcl-s3-folder"),
			PrepareProject: helpers.HCLPrepareProject,
			ExtraRuntimeValidation: func(t *testing.T, stack integration.RuntimeValidationStackInfo) {
				maxWait := 10 * time.Minute
				endpoint := stack.Outputs["website_url"].(string)
				helpers.AssertHTTPResultWithRetry(t, endpoint, nil, maxWait, func(body string) bool {
					return assert.Contains(t, body, "Hello, S3!")
				})
			},
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsCsAssumeRole(t *testing.T) {
	nanos := time.Now().UnixNano()
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-cs-assume-role", "create-role"),
			Config: map[string]string{
				"aws-cs-create-role:unprivilegedUsername": fmt.Sprintf("unpriv-cs-%d", nanos),
			},
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsApiGatewayPyRoutes(t *testing.T) {
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-apigateway-py-routes"),
			ExtraRuntimeValidation: func(t *testing.T, stack integration.RuntimeValidationStackInfo) {
				maxWait := 10 * time.Minute
				endpoint := stack.Outputs["url"].(string)
				helpers.AssertHTTPResultWithRetry(t, endpoint+"lambda", nil, maxWait, func(body string) bool {
					return assert.Contains(t, body, "Hello, API Gateway!")
				})
			},
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsApiGatewayTsRoutes(t *testing.T) {
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-apigateway-ts-routes"),
			ExtraRuntimeValidation: func(t *testing.T, stack integration.RuntimeValidationStackInfo) {
				maxWait := 10 * time.Minute
				endpoint := stack.Outputs["url"].(string)
				helpers.AssertHTTPResultWithRetry(t, endpoint+"lambda", nil, maxWait, func(body string) bool {
					return assert.Contains(t, body, "Hello, API Gateway!")
				})
			},
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsPyAppSync(t *testing.T) {
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-py-appsync"),
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsGoAppSync(t *testing.T) {
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-go-appsync"),
			// TODO[pulumi/examples#1118]: Fix issue with extra runtime validation
			// ExtraRuntimeValidation: func(t *testing.T, stack integration.RuntimeValidationStackInfo) {
			// 	maxWait := 8 * time.Minute

			// 	endpoint := stack.Outputs["endpoint"].(string)
			// 	mutation := "mutation AddTenant { addTenant(id: \"123\", name: \"FirstCorp\") { id name } }"

			// 	finalURL := fmt.Sprintf("%s?query=%s", endpoint, url.QueryEscape(mutation))

			// 	key := stack.Outputs["key"].(string)
			// 	headersMap := map[string]string{
			// 		"Content-Type": "application/graphql",
			// 		"x-api-key":    key,
			// 	}

			// 	helpers.AssertHTTPResultShapeWithRetry(t, finalURL, headersMap, maxWait, func(body string) bool {
			// 		return !strings.Contains(body, "AccessDeniedException")
			// 	}, func(body string) bool {
			// 		return assert.Contains(t, body, "FirstCorp")
			// 	})
			// },
		})
	helpers.ProgramTest(t, &test)
}

func TestAccAwsPyAssumeRole(t *testing.T) {
	nanos := time.Now().UnixNano()
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-py-assume-role", "create-role"),
			Config: map[string]string{
				"aws-py-create-role:unprivilegedUsername": fmt.Sprintf("unpriv-py-%d", nanos),
			},
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsPyResources(t *testing.T) {
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-py-resources"),
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsGoResources(t *testing.T) {
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-go-resources"),
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsPyStepFunctions(t *testing.T) {
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-py-stepfunctions"),
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsPyWebserver(t *testing.T) {
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-py-webserver"),
			ExtraRuntimeValidation: func(t *testing.T, stack integration.RuntimeValidationStackInfo) {
				helpers.AssertHTTPResult(t, "http://"+stack.Outputs["public_dns"].(string), nil, func(body string) bool {
					return assert.Contains(t, body, "Hello, World!")
				})
			},
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsTsAirflow(t *testing.T) {
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-ts-airflow"),
			Config: map[string]string{
				"airflow:dbPassword": "secretP4ssword",
			},
			ExtraRuntimeValidation: func(t *testing.T, stack integration.RuntimeValidationStackInfo) {
				maxWait := 15 * time.Minute
				endpoint := stack.Outputs["airflowEndpoint"].(string)
				// The API server can answer before the scheduler is ready.
				healthy := func(body string) bool {
					var health struct {
						Scheduler struct {
							Status string `json:"status"`
						} `json:"scheduler"`
					}
					return json.Unmarshal([]byte(body), &health) == nil && health.Scheduler.Status == "healthy"
				}
				assert.True(t, helpers.AssertHTTPResultShapeWithRetry(t, endpoint+"/api/v2/monitor/health", nil, maxWait, healthy, healthy))
			},
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsTsApiGateway(t *testing.T) {
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-ts-apigateway"),
			ExtraRuntimeValidation: func(t *testing.T, stack integration.RuntimeValidationStackInfo) {
				maxWait := 10 * time.Minute
				endpoint := stack.Outputs["endpoint"].(string)
				helpers.AssertHTTPResultWithRetry(t, endpoint+"hello", nil, maxWait, func(body string) bool {
					return assert.Contains(t, body, "route")
				})
			},
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsTsAppSync(t *testing.T) {
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-ts-appsync"),
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsTsAssumeRole(t *testing.T) {
	nanos := time.Now().UnixNano()
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-ts-assume-role", "create-role"),
			Config: map[string]string{
				"aws-ts-create-role:unprivilegedUsername": fmt.Sprintf("unpriv-%d", nanos),
			},
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsTsContainers(t *testing.T) {
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-ts-containers"),
			ExtraRuntimeValidation: func(t *testing.T, stack integration.RuntimeValidationStackInfo) {
				maxWait := 15 * time.Minute
				endpoint := stack.Outputs["frontendURL"].(string)
				helpers.AssertHTTPResultWithRetry(t, endpoint, nil, maxWait, func(body string) bool {
					return assert.Contains(t, body, "Hello, Pulumi!")
				})
			},
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsTsEc2Provisioners(t *testing.T) {
	checkAccAwsEc2Provisioners(t, "aws-ts-ec2-provisioners")
}

func TestAccAwsPyEc2Provisioners(t *testing.T) {
	checkAccAwsEc2Provisioners(t, "aws-py-ec2-provisioners")
}

func checkAccAwsEc2Provisioners(t *testing.T, dir string) {
	sess, err := session.NewSession(&aws.Config{
		Region: aws.String(getAwsRegion()),
	},
	)
	assert.NoError(t, err)
	svc := ec2.New(sess)
	keyName, err := resource.NewUniqueHex("test-keyname", 8, 20)
	assert.NoError(t, err)
	t.Logf("Creating keypair %s.\n", keyName)
	key, err := svc.CreateKeyPair(&ec2.CreateKeyPairInput{
		KeyName: aws.String(keyName),
	})
	assert.NoError(t, err)
	if err != nil {
		return
	}
	defer func() {
		t.Logf("Deleting keypair %s.\n", keyName)
		_, err := svc.DeleteKeyPair(&ec2.DeleteKeyPairInput{
			KeyName: aws.String(keyName),
		})
		assert.NoError(t, err)
	}()
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", dir),
			Config: map[string]string{
				"keyName": aws.StringValue(key.KeyName),
			},
			Secrets: map[string]string{
				"privateKey": base64.StdEncoding.EncodeToString([]byte(aws.StringValue(key.KeyMaterial))),
			},
			ExtraRuntimeValidation: func(t *testing.T, stack integration.RuntimeValidationStackInfo) {
				catConfigStdout := stack.Outputs["catConfigStdout"]
				assert.NotEmpty(t, catConfigStdout)
			},
		})
	helpers.ProgramTest(t, &test)
}

func TestAccAwsTsEks(t *testing.T) {
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-ts-eks"),
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsTsNextjs(t *testing.T) {
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-ts-nextjs"),
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsTsPernVotingApp(t *testing.T) {
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-ts-pern-voting-app"),
			Config: map[string]string{
				"voting-app:sql-admin-name": "pulumiadmin",
				"voting-app:sql-user-name":  "appuser",
			},
			Secrets: map[string]string{
				"voting-app:sql-admin-password": "2Password2",
				"voting-app:sql-user-password":  "2Password2",
			},
			ExtraRuntimeValidation: func(t *testing.T, stack integration.RuntimeValidationStackInfo) {
				maxWait := 10 * time.Minute
				endpoint := "http://" + stack.Outputs["URL"].(string)
				helpers.AssertHTTPResultWithRetry(t, endpoint, nil, maxWait, func(body string) bool {
					return assert.Contains(t, body, "Voting App")
				})
			},
		})

	integration.ProgramTest(t, &test)
}

func TestAccAwsTsEksHelloWorld(t *testing.T) {
	t.Skip("Skip due to frequent failures: `timeout while waiting for state to become 'ACTIVE'`")
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-ts-eks-hello-world"),
			ExtraRuntimeValidation: func(t *testing.T, stack integration.RuntimeValidationStackInfo) {
				maxWait := 10 * time.Minute
				endpoint := stack.Outputs["serviceHostname"].(string)
				helpers.AssertHTTPResultWithRetry(t, endpoint, nil, maxWait, func(body string) bool {
					return assert.Contains(t, body, "Welcome to nginx")
				})
			},
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsTsHelloFargate(t *testing.T) {
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-ts-hello-fargate"),
			ExtraRuntimeValidation: func(t *testing.T, stack integration.RuntimeValidationStackInfo) {
				maxWait := 10 * time.Minute
				endpoint := stack.Outputs["url"].(string)
				helpers.AssertHTTPResultWithRetry(t, endpoint, nil, maxWait, func(body string) bool {
					return assert.Contains(t, body, "Hello World!")
				})
			},
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsTsPulumiWebhooks(t *testing.T) {
	sharedSecret := "test-shared-secret"
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-ts-pulumi-webhooks"),
			Config: map[string]string{
				"cloud:provider":                      "aws",
				"aws-ts-pulumi-webhooks:slackChannel": "general",
				"aws-ts-pulumi-webhooks:slackWebhook": "https://hooks.slack.com/services/T00000000/B00000000/XXXXXXXXXXXXXXXXXXXXXXXX",
				"aws-ts-pulumi-webhooks:sharedSecret": sharedSecret,
			},
			ExtraRuntimeValidation: func(t *testing.T, stack integration.RuntimeValidationStackInfo) {
				url := stack.Outputs["url"]
				body := `{"user":{"name":"test"}}`
				mac := hmac.New(sha256.New, []byte(sharedSecret))
				mac.Write([]byte(body))
				signature := hex.EncodeToString(mac.Sum(nil))
				wrongSignature := strings.Repeat("0", len(signature))

				badRequest := func(status int) bool { return status == http.StatusBadRequest }
				assertHTTPPostStatus(t, url, nil, body, badRequest)
				assertHTTPPostStatus(t, url, map[string]string{"Pulumi-Webhook-Signature": "short"}, body, badRequest)
				assertHTTPPostStatus(t, url, map[string]string{"Pulumi-Webhook-Signature": wrongSignature}, body, badRequest)

				// The app accepts this request. Then Slack rejects the webhook URL of this test, and API Gateway answers 502.
				assertHTTPPostStatus(t, url, map[string]string{"Pulumi-Webhook-Signature": signature}, body,
					func(status int) bool { return status == http.StatusBadGateway })
			},
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsTsPulumiMiniflux(t *testing.T) {
	t.Skip("Skip until ECS Service supports custom timeouts")
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-ts-pulumi-miniflux"),
			Config: map[string]string{
				"aws-ts-pulumi-miniflux:db_name":        "miniflux",
				"aws-ts-pulumi-miniflux:db_username":    "minifluxuser",
				"aws-ts-pulumi-miniflux:db_password":    "2Password2",
				"aws-ts-pulumi-miniflux:admin_username": "adminuser",
				"aws-ts-pulumi-miniflux:admin_password": "2Password2",
			},
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsTsResources(t *testing.T) {
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-ts-resources"),
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsTsS3LambdaCopyZip(t *testing.T) {
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-ts-s3-lambda-copyzip"),
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsTsSlackbot(t *testing.T) {
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-ts-slackbot"),
			Config: map[string]string{
				"mentionbot:slackToken":        "XXX",
				"mentionbot:verificationToken": "YYY",
			},
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsTsStepFunctions(t *testing.T) {
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-ts-stepfunctions"),
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsTsThumbnailer(t *testing.T) {
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-ts-thumbnailer"),
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsTsLambdaThumbnailer(t *testing.T) {
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-ts-lambda-thumbnailer"),
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsTsTwitterAthena(t *testing.T) {
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-ts-twitter-athena"),
			Config: map[string]string{
				"aws-ts-twitter-athena:twitterQuery": "smurfs",
			},
			Secrets: map[string]string{
				"aws-ts-twitter-athena:twitterBearerToken": "xyz",
			},
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsTsLambdaEfs(t *testing.T) {
	t.Skip("times out https://github.com/pulumi/examples/issues/1728")
	test := getAWSBase(t).
		With(integration.ProgramTestOptions{
			Dir: path.Join(getCwd(t), "..", "..", "aws-ts-lambda-efs"),
		})

	helpers.ProgramTest(t, &test)
}

func TestAccAwsTsAwsxVpcStateMigration(t *testing.T) {
	root := path.Join(getCwd(t), "..", "..", "aws-ts-awsx-vpc-state-migration")
	for _, direct := range []bool{false, true} {
		name := "sequential"
		if direct {
			name = "direct"
		}
		t.Run(name, func(t *testing.T) {
			var originalIDs map[string]string
			validate := func(t *testing.T, stack integration.RuntimeValidationStackInfo) {
				ids := map[string]string{}
				for _, r := range stack.Deployment.Resources {
					if r.Custom && !strings.HasPrefix(string(r.Type), "pulumi:providers:") {
						// This example has exactly one managed resource of each type.
						assert.NotEmpty(t, r.ID)
						ids[string(r.Type)] = string(r.ID)
					}
				}
				assert.Len(t, ids, 6)
				if originalIDs == nil {
					originalIDs = ids
				} else {
					assert.Equal(t, originalIDs, ids, "migrations must preserve every AWS resource ID")
				}
				assert.Equal(t, ids["aws:ec2/vpc:Vpc"], stack.Outputs["vpcId"])
				assert.Equal(t, ids["aws:ec2/securityGroup:SecurityGroup"], stack.Outputs["databaseSecurityGroupId"])
				for _, r := range stack.Deployment.Resources {
					if r.Type == "aws:ec2/securityGroup:SecurityGroup" {
						assert.Equal(t, ids["aws:ec2/vpc:Vpc"], r.Inputs["vpcId"])
					}
				}
			}
			edits := []integration.EditDir{}
			if !direct {
				edits = append(edits, integration.EditDir{
					Dir:                    path.Join(root, "v2"),
					Additive:               true,
					ExtraRuntimeValidation: validate,
				})
			}
			edits = append(edits,
				integration.EditDir{Dir: path.Join(root, "v3"), Additive: true, ExtraRuntimeValidation: validate},
				integration.EditDir{Dir: path.Join(root, "v3"), Additive: true, ExpectNoChanges: true, ExtraRuntimeValidation: validate},
			)
			test := getAWSBase(t).With(integration.ProgramTestOptions{
				Dir:             root,
				RelativeWorkDir: "v1",
				Config: map[string]string{
					"aws:region":       "us-west-2",
					"availabilityZone": "us-west-2a",
				},
				ExtraRuntimeValidation: validate,
				EditDirs:               edits,
			})
			helpers.ProgramTest(t, &test)
		})
	}
}

// assertHTTPPostStatus sends a JSON body, and fails the test if no response has an accepted status in one minute.
func assertHTTPPostStatus(t *testing.T, output interface{}, headers map[string]string, body string, accept func(int) bool) bool {
	url, ok := output.(string)
	if !assert.True(t, ok, fmt.Sprintf("expected `%s` output", output)) {
		return false
	}

	client := &http.Client{Timeout: 30 * time.Second}
	last := "no response"
	for deadline := time.Now().Add(time.Minute); time.Now().Before(deadline); time.Sleep(5 * time.Second) {
		req, err := http.NewRequest("POST", url, strings.NewReader(body))
		if !assert.NoError(t, err) {
			return false
		}
		req.Header.Set("Content-Type", "application/json")
		for k, v := range headers {
			req.Header.Set(k, v)
		}

		resp, err := client.Do(req)
		if err != nil {
			last = err.Error()
			continue
		}
		resp.Body.Close()
		if accept(resp.StatusCode) {
			return true
		}
		last = resp.Status
	}
	return assert.Fail(t, "unexpected response", "POST %s: %s", url, last)
}
