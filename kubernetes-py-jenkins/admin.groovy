// Creates the user from the Pulumi config. Jenkins runs this script at every start.

import hudson.model.User
import jenkins.model.Jenkins

def username = System.getenv("JENKINS_USERNAME")

if (User.getById(username, false) == null) {
    Jenkins.get().securityRealm.createAccount(username, System.getenv("JENKINS_PASSWORD"))
}
