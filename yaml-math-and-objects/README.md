[![Deploy this example with Pulumi](https://www.pulumi.com/images/deploy-with-pulumi/dark.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/yaml-math-and-objects/README.md#gh-light-mode-only)
[![Deploy this example with Pulumi](https://get.pulumi.com/new/button-light.svg)](https://app.pulumi.com/new?template=https://github.com/pulumi/examples/blob/master/yaml-math-and-objects/README.md#gh-dark-mode-only)

# Math, collection, and string manipulation in YAML

In addition to programming languages such as Python, Go, TypeScript, and C#, Pulumi also supports YAML.
However, YAML is limited when it comes to constructs such as loops and conditionals and it is not always obvious how one can do math in a Pulumi YAML program.
Similarly, using the `pulumi-std` library can be a little tricky.

This project is meant to provide some YAML program examples for these use-cases.

## Prerequisites

1. [Install Pulumi](https://www.pulumi.com/docs/get-started/install/)
2. [Install `bc`](https://www.gnu.org/software/bc/), which the program uses to calculate `minLower`

## Deploying the example

1. Create a new stack:

   ```bash
   pulumi stack init dev
   ```

2. Deploy the stack:

   ```bash
   pulumi up
   ```

   This creates a random string and outputs some values used in the code.

3. Tinker with the stack config values in `Pulumi.yaml` or via `pulumi config set` commands to see what happens when you:

   * Change the length of the string.
     * Change `length` to, say, `32`.
     * Run `pulumi up` and you should see that `minLower` is now set to one-fourth(ish) of whatever value you set for the length and there are at least that many lowercase letters in the string.
   * Disable using lowercase characters.
     * Change `useLowerCase` to `false`.
     * Run `pulumi up` and you should see that there are no lowercase characters and the stack output shows `minLower` set to 0.
   * Change one of the key-value pairs in `configKeepersArray`.
     * Run `pulumi up` and see that the array map is updated and that a new string is generated since that's what the `keepers` property is for — to trigger a regeneration of the key even though no property directly related to the resource like length, etc. is changed.

## Cleaning up

Remove the resources and the stack:

```bash
pulumi destroy
pulumi stack rm
```

## References

* [Pulumi YAML Docs Page](https://www.pulumi.com/docs/iac/languages-sdks/yaml/)
* [Pulumi YAML Language Reference](https://www.pulumi.com/docs/iac/languages-sdks/yaml/yaml-language-reference/)
* [pulumi-std Function List](https://www.pulumi.com/registry/packages/std/api-docs/)
  * These are functions that are available to YAML programs.

## Tips and tricks for using the pulumi-std functions

Start with the functions list page in the Pulumi Registry, [pulumi-std Function List](https://www.pulumi.com/registry/packages/std/api-docs/).
Here you will find the list of functions that are available.

To understand how to use a given function, click on the link from the function list page.
This will take you to the documentation page for the function.
From here you can learn two important things:

* What the function does.
* What the function's input parameters are.

To understand what the function does, read the explanation at the top of the page.

To understand the function's inputs, select YAML as the language and look for the list of supported arguments. This will list the inputs' names and types (e.g. string, array, etc).

For example, look at [std-merge](https://www.pulumi.com/registry/packages/std/api-docs/merge/).
You'll see it expects a single parameter named `input` that is an array of maps.
So something like: `[goo:"foo", moo:"boo"]` and if you look at the Pulumi YAML program in this folder you'll see how that is represented in YAML.

Now, look at [std-split](https://www.pulumi.com/registry/packages/std/api-docs/split/) and you'll see it wants two parameters: `separator` and `text`.
