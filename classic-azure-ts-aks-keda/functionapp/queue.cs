using Microsoft.Azure.Functions.Worker;
using Microsoft.Extensions.Logging;

namespace queue
{
    public class Queue(ILogger<Queue> log)
    {
        [Function("queue")]
        public void Run([QueueTrigger("%queuename%", Connection = "queueConnectionString")] string myQueueItem)
        {
            log.LogInformation("C# Queue trigger function processed: {myQueueItem}", myQueueItem);
        }
    }
}
