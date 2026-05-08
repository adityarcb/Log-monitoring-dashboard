pipeline {
    agent {
        docker {
            image 'maven:3.9-eclipse-temurin-17'
            args '-v /var/run/docker.sock:/var/run/docker.sock'
        }
    }

    environment {
        DOCKER_REGISTRY = 'ghcr.io'
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Build') {
            steps {
                sh 'chmod +x log-parser/mvnw'
                sh './log-parser/mvnw -f log-parser/pom.xml clean package -DskipTests'
            }
        }

        stage('Test') {
            steps {
                sh './log-parser/mvnw -f log-parser/pom.xml test'
            }
            post {
                always {
                    junit 'log-parser/target/surefire-reports/*.xml'
                }
            }
        }

        stage('Dockerize') {
            steps {
                sh 'docker compose build'
            }
        }

        stage('Push') {
            steps {
                sh 'docker compose push'
            }
        }

        stage('Deploy') {
            steps {
                sh 'docker compose up -d --remove-orphans'
            }
        }
    }

    post {
        always {
            cleanWs()
        }
        success {
            echo 'Pipeline completed successfully!'
        }
        failure {
            echo 'Pipeline failed. Check the logs for details.'
        }
    }
}
