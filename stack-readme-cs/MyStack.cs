using Pulumi;

class MyStack : Stack
{
    public MyStack()
    {
        this.StrVar = Output.Create("foo");
        this.ArrVar = Output.Create(new string[] { "fizz", "buzz" });
        this.Readme = Output.Create(System.IO.File.ReadAllText("./Pulumi.README.md"));
    }

    [Output("strVar")]
    public Output<string> StrVar { get; set; }

    [Output("arrVar")]
    public Output<string[]> ArrVar { get; set; }

    [Output("readme")]
    public Output<string> Readme { get; set; }

}
