# SimpleBot

Bot Framework v4 empty bot sample.

This bot has been created using [Bot Framework](https://dev.botframework.com), it shows the minimum code required to build a bot. Microsoft has archived the Bot Framework SDK. Its successor is the [Microsoft 365 Agents SDK](https://learn.microsoft.com/en-us/microsoft-365/agents-sdk/bf-migration-guidance).

## Prerequisites

- [.NET SDK](https://dotnet.microsoft.com/download) version 10

  ```bash
  # determine dotnet version
  dotnet --version
  ```

## To try this sample

- In a terminal, navigate to `SimpleBot`

    ```bash
    # change into project folder
    cd SimpleBot
    ```

- Run the bot from a terminal or from Visual Studio, choose option A or B.

  A) From a terminal

  ```bash
  # run the bot
  dotnet run
  ```

  B) Or from Visual Studio

  - Launch Visual Studio
  - File -> Open -> Project/Solution
  - Navigate to `SimpleBot` folder
  - Select `SimpleBot.csproj` file
  - Press `F5` to run the project

## Testing the bot using Microsoft 365 Agents Playground

[Microsoft 365 Agents Playground](https://learn.microsoft.com/en-us/microsoft-365/agents-sdk/test-with-toolkit-project) allows bot developers to test and debug their bots on localhost, in a chat in the browser.

- Install the Agents Playground with `winget install agentsplayground` (Windows) or `npm install -g @microsoft/m365agentsplayground`

### Connect to the bot using Microsoft 365 Agents Playground

- Run the bot
- In a second terminal, run `agentsplayground -e "http://localhost:3978/api/messages" -c "emulator"`

## Deploy the bot to Azure

To learn more about deploying a bot to Azure, see [Deploy your bot to Azure](https://aka.ms/azuredeployment) for a complete list of deployment instructions.

## Further reading

- [Bot Framework Documentation](https://docs.botframework.com)
- [Bot Basics](https://docs.microsoft.com/azure/bot-service/bot-builder-basics?view=azure-bot-service-4.0)
- [Activity processing](https://docs.microsoft.com/en-us/azure/bot-service/bot-builder-concept-activity-processing?view=azure-bot-service-4.0)
- [Azure Bot Service Introduction](https://docs.microsoft.com/azure/bot-service/bot-service-overview-introduction?view=azure-bot-service-4.0)
- [Azure Bot Service Documentation](https://docs.microsoft.com/azure/bot-service/?view=azure-bot-service-4.0)
- [.NET CLI](https://learn.microsoft.com/en-us/dotnet/core/tools/)
- [Azure CLI](https://docs.microsoft.com/cli/azure/?view=azure-cli-latest)
- [Azure Portal](https://portal.azure.com)
- [Language Understanding using CLU](https://learn.microsoft.com/en-us/azure/ai-services/language-service/conversational-language-understanding/overview)
- [Integrate CLU with the Bot Framework](https://learn.microsoft.com/en-us/azure/ai-services/language-service/conversational-language-understanding/tutorials/bot-framework)
- [Channels and Bot Connector Service](https://docs.microsoft.com/en-us/azure/bot-service/bot-concepts?view=azure-bot-service-4.0)
