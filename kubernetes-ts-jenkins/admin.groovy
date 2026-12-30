// Creates the user from the Pulumi config at the first start, when Jenkins has no users. Jenkins runs this script at
// every start. Jenkins creates the folder of a user before the file config.xml in it, so only the file shows that there
// is a user.

import jenkins.model.Jenkins

def jenkins = Jenkins.get()
def userFolders = new File(jenkins.rootDir, "users").listFiles() ?: []

if (!userFolders.any { new File(it, "config.xml").exists() }) {
    jenkins.securityRealm.createAccount(System.getenv("JENKINS_USERNAME"), System.getenv("JENKINS_PASSWORD"))
}
